from pathlib import Path
import asyncio
import io
import re
import unicodedata
from xml.sax.saxutils import escape
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, Query, HTTPException
from fastapi.responses import Response
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image
from core import logger, get_object, current_user, enrich_order, parse_dt, shrink_image, can_work_on
from routes_orders import get_order_or_404
from routes_settings import get_settings

router = APIRouter(prefix="/api")

MAX_PX = 1000
JPEG_QUALITY = 70
GOLD = colors.HexColor("#B45309")
INK = colors.HexColor("#18181B")
MUTED = colors.HexColor("#71717A")
LINE = colors.HexColor("#E4E4E7")
AMBER = colors.HexColor("#D97706")
EMERALD = colors.HexColor("#059669")
BLUE = colors.HexColor("#2563EB")

H1 = ParagraphStyle("h1", fontName="Helvetica-Bold", fontSize=18, textColor=INK, leading=22)
H2 = ParagraphStyle("h2", fontName="Helvetica-Bold", fontSize=11, textColor=GOLD, spaceBefore=12, spaceAfter=6)
BODY = ParagraphStyle("body", fontName="Helvetica", fontSize=10, textColor=INK, leading=14)
SMALL = ParagraphStyle("small", fontName="Helvetica", fontSize=8, textColor=MUTED, leading=10)
ALERT_TITLE = ParagraphStyle("alert_title", fontName="Helvetica-Bold", fontSize=10, textColor=colors.white, leading=13)
ALERT_BODY = ParagraphStyle("alert_body", fontName="Helvetica", fontSize=9, textColor=colors.white, leading=12)
OBS_BODY = ParagraphStyle("obs_body", fontName="Helvetica", fontSize=10, textColor=INK, leading=14, leftIndent=10, rightIndent=10)


MANDALA = (Path(__file__).parent / "assets" / "mandala.png").read_bytes()

SUBTIPOS_LABELS = {
    "solo_cera": "Solo cera (Termina en Inyección)",
    "con_molde": "Con todo y molde (Termina en Inyección)",
    "resina_estandar": "Resina estándar (Solo impresión)",
    "resina_castable": "Resina castable (Va a Casting/Fundición)",
}


def compress(data: bytes) -> io.BytesIO | None:
    try:
        return io.BytesIO(shrink_image(data, MAX_PX, JPEG_QUALITY))
    except Exception as e:
        logger.error(f"PDF image compress failed: {e}")
        return None


async def load_photo(path):
    try:
        data, _ = await asyncio.to_thread(get_object, path)
        return await asyncio.to_thread(compress, data)
    except Exception as e:
        logger.error(f"PDF photo fetch failed: {e}")
        return None


def fmt(iso, tz):
    d = parse_dt(iso)
    return d.astimezone(tz).strftime("%d/%m/%Y %H:%M") if d else "—"


def esc(v):
    return escape(str(v)) if v not in (None, "") else "—"


def kv_table(rows, widths):
    t = Table([[Paragraph(f"<b>{k}</b>", SMALL), Paragraph(esc(v), BODY)] for k, v in rows], colWidths=widths)
    t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE),
                           ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4)]))
    return t


def photo_grid(buffers, width):
    cols, gap = 3, 0.3 * cm
    cell = (width - gap * (cols - 1)) / cols
    imgs = []
    for b in buffers:
        im = Image(b)
        ratio = im.imageHeight / im.imageWidth
        im.drawWidth, im.drawHeight = (cell, cell * ratio) if ratio <= 1 else (cell / ratio, cell)
        imgs.append(im)
    rows = [imgs[i:i + cols] + [""] * (cols - len(imgs[i:i + cols])) for i in range(0, len(imgs), cols)]
    t = Table(rows, colWidths=[cell + gap] * cols)
    t.setStyle(TableStyle([("ALIGN", (0, 0), (-1, -1), "CENTER"), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                           ("BOTTOMPADDING", (0, 0), (-1, -1), 8)]))
    return t


def parse_route_from_notas(notas=""):
    if not notas:
        return None
    matches = list(re.finditer(r"\[RUTA:\s*([^\]]+)\]", notas))
    if not matches:
        return None
    last = matches[-1]
    stages = [s.strip() for s in last.group(1).split(">") if s.strip()]
    return stages if len(stages) >= 2 else None


def build_route_table(route, width):
    if not route:
        return None
    cell_w = width / len(route)
    cells = []
    for i, stage in enumerate(route):
        cells.append(Paragraph(f"<b>{esc(stage)}</b>", ParagraphStyle(f"route_{i}", fontName="Helvetica", fontSize=8, textColor=colors.white, alignment=1)))
    t = Table([cells], colWidths=[cell_w] * len(route))
    for i, stage in enumerate(route):
        if i == 0:
            bg = colors.HexColor("#065F46")
        elif i == len(route) - 1:
            bg = colors.HexColor("#92400E")
        else:
            bg = colors.HexColor("#6B7280")
        t.setStyle(TableStyle([("BACKGROUND", (i, 0), (i, 0), bg)]))
    t.setStyle(TableStyle([
        ("BOX", (0, 0), (-1, -1), 0.5, LINE),
        ("INNERGRID", (0, 0), (-1, -1), 0.3, LINE),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))
    return t


SPEC_TITLE = ParagraphStyle("spec_t", fontName="Helvetica-Bold", fontSize=15, textColor=colors.HexColor("#922B21"), leading=19)
SPEC_DESC = ParagraphStyle("spec_d", fontName="Helvetica-Bold", fontSize=14, textColor=colors.black, leading=20)
SPEC_BODY = ParagraphStyle("spec_b", fontName="Helvetica", fontSize=13, textColor=colors.black, leading=19)
NOTE_TAGS = [r"\[RUTA:[^\]]*\]", r"\[PAUSADO[^\]]*\]:[^\n]*", r"\[REANUDADO[^\]]*\]", r"\[REPETIR\]:[^\n]*", r"\[ANTICIPO_OBLIGATORIO\]:[^\n]*"]


def clean_notes(notas):
    for rx in NOTE_TAGS:
        notas = re.sub(rx, "", notas or "")
    return "\n".join(line.strip() for line in notas.splitlines() if line.strip())


def client_specs_box(o, width, route):
    rows = [Paragraph("ESPECIFICACIONES DEL CLIENTE", SPEC_TITLE)]
    if o.get("descripcion"):
        rows.append(Paragraph(esc(o["descripcion"]), SPEC_DESC))
    peso = f"{o['peso_metal']} g" if o.get("peso_metal") else None
    for k, v in [("Metal", o.get("metal")), ("Piedra", o.get("piedra")), ("Peso", peso)]:
        if v not in (None, ""):
            rows.append(Paragraph(f"<b>{k}:</b> {esc(v)}", SPEC_BODY))
    libres = []
    for line in clean_notes(o.get("notas")).splitlines():
        m = re.match(r"^\s*([A-Za-zÁÉÍÓÚÑáéíóúñ/ .]{2,24}):\s*(.+)$", line)
        if m:
            rows.append(Paragraph(f"<b>{esc(m.group(1).strip())}:</b> {esc(m.group(2).strip())}", SPEC_BODY))
        else:
            libres.append(esc(line))
    if libres:
        rows.append(Paragraph(f"<b>Notas:</b> {'<br/>'.join(libres)}", SPEC_BODY))
    if route:
        rows.append(Paragraph(f"<b>RUTA:</b> {esc(' > '.join(route))}", SPEC_BODY))
    t = Table([[r] for r in rows], colWidths=[width])
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FFF3B0")),
                           ("LINEBEFORE", (0, 0), (0, -1), 5, colors.HexColor("#C0392B")),
                           ("LEFTPADDING", (0, 0), (-1, -1), 14), ("RIGHTPADDING", (0, 0), (-1, -1), 12),
                           ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                           ("TOPPADDING", (0, 0), (-1, 0), 12), ("BOTTOMPADDING", (0, -1), (-1, -1), 12)]))
    return t


def build_pdf(o, photos, tz, logo_data, negocio, is_staff) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, leftMargin=1.6 * cm, rightMargin=1.6 * cm,
                            topMargin=1.4 * cm, bottomMargin=1.4 * cm, title=f"Orden {o['id'][:8].upper()}")
    width = doc.width
    logo = Image(io.BytesIO(logo_data), width=1.8 * cm, height=1.8 * cm, kind="proportional") if logo_data else ""
    
    head = Table([[logo, [Paragraph(esc(negocio.get("nombre")), SMALL), Paragraph("Orden de Trabajo", H1),
                          Paragraph(f"Pedido #{o['id'][:8].upper()} · Creado {fmt(o.get('created_at'), tz)}", SMALL)],
                   [Paragraph(f"<b>Entrega estimada</b><br/>{fmt(o.get('fecha_entrega'), tz)}", BODY),
                    Paragraph(f"Etapa: {esc(o.get('stage'))}", SMALL)]]],
                 colWidths=[2.2 * cm, width - 7.2 * cm, 5 * cm])
    
    head.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LINEBELOW", (0, 0), (-1, 0), 1.2, GOLD),
                              ("BOTTOMPADDING", (0, 0), (-1, -1), 10)]))
    
    peso = f"{o['peso_metal']} g" if o.get("peso_metal") else None
    sub_tipo_label = SUBTIPOS_LABELS.get(o.get("sub_tipo_3d"), "")
    route = parse_route_from_notas(o.get("notas", ""))
    
    story = [head, Spacer(1, 0.35 * cm), client_specs_box(o, width, route),
             Paragraph("Datos del cliente", H2),
             kv_table([("Nombre", o.get("cliente")), ("Teléfono", o.get("telefono_cliente"))], [4 * cm, width - 4 * cm])]

    # ✅ NUEVO: Sección de especificaciones técnicas (si aplica)
    specs = []
    if o.get("tipo"):
        specs.append(("Tipo de trabajo", o.get("tipo")))
    if sub_tipo_label:
        specs.append(("Subtipo de entrega", sub_tipo_label))
    if o.get("metal"):
        specs.append(("Metal", o.get("metal")))
    if peso:
        specs.append(("Peso del metal", peso))
    if o.get("piedra"):
        specs.append(("Tipo de piedra", o.get("piedra")))
    
    if specs:
        story.append(Paragraph("Especificaciones técnicas", H2))
        story.append(kv_table(specs, [4 * cm, width - 4 * cm]))

    # ✅ NUEVO: Sección de ruta del pedido
    if route:
        story.append(Paragraph("Ruta del pedido", H2))
        story.append(build_route_table(route, width))
        story.append(Spacer(1, 0.3 * cm))

    # ✅ Sección de condición de anticipo (opcional según checkbox)
    requiere_anticipo = o.get("requiere_anticipo", True)
    total = float(o.get("precio") or 0)
    anticipo_50 = total * 0.5
    
    if requiere_anticipo and total > 0:
        alert_content = [
            [Paragraph("<b>⚠ CONDICIÓN DE PAGO OBLIGATORIA</b>", ALERT_TITLE)],
            [Paragraph(
                f"Se requiere el <b>50% de anticipo (Q{anticipo_50:,.2f})</b> para iniciar el trabajo. "
                f"<b>Sin el anticipo no se comienza la fabricación de la pieza.</b> "
                f"El saldo restante (Q{anticipo_50:,.2f}) se liquida contra entrega.",
                ALERT_BODY
            )]
        ]
        alert_table = Table(alert_content, colWidths=[width - 0.4 * cm])
        alert_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), AMBER),
            ("BOX", (0, 0), (-1, -1), 1, colors.HexColor("#92400E")),
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ("LEFTPADDING", (0, 0), (-1, -1), 10),
            ("RIGHTPADDING", (0, 0), (-1, -1), 10),
        ]))
        story.append(Paragraph("Condiciones de pago", H2))
        story.append(alert_table)
        story.append(Spacer(1, 0.3 * cm))
    elif not requiere_anticipo and total > 0:
        trust_content = [
            [Paragraph("<b>✓ CLIENTE DE CONFIANZA</b>", ParagraphStyle("trust_title", fontName="Helvetica-Bold", fontSize=10, textColor=colors.white, leading=13))],
            [Paragraph(
                f"Cliente con crédito aprobado. Precio total: <b>Q{total:,.2f}</b>. "
                f"Condiciones de pago según acuerdo comercial.",
                ParagraphStyle("trust_body", fontName="Helvetica", fontSize=9, textColor=colors.white, leading=12)
            )]
        ]
        trust_table = Table(trust_content, colWidths=[width - 0.4 * cm])
        trust_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), EMERALD),
            ("BOX", (0, 0), (-1, -1), 1, colors.HexColor("#065F46")),
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ("LEFTPADDING", (0, 0), (-1, -1), 10),
            ("RIGHTPADDING", (0, 0), (-1, -1), 10),
        ]))
        story.append(Paragraph("Condiciones de pago", H2))
        story.append(trust_table)
        story.append(Spacer(1, 0.3 * cm))

    # --- SECCIÓN FINANCIERA (Solo para Admin y Ventas) ---
    if is_staff:
        abonado = o.get("abonado", 0)
        saldo = o.get("saldo", 0)
        
        fin_rows = [
            ("Total", f"Q{total:,.2f}"),
            ("Abonado", f"Q{abonado:,.2f}"),
            ("Saldo Pendiente", f"Q{saldo:,.2f}")
        ]
        story.append(Paragraph("Estado de Cuenta (interno)", H2))
        story.append(kv_table(fin_rows, [4 * cm, width - 4 * cm]))

    # ✅ FOTOS DE REFERENCIA (siempre visibles para evitar reclamos)
    if photos:
        story.append(Paragraph("📸 Fotos de referencia del cliente", H2))
        story.append(Paragraph("Las siguientes imágenes fueron proporcionadas por el cliente como referencia del trabajo solicitado:", SMALL))
        story.append(Spacer(1, 0.2 * cm))
        story.append(photo_grid(photos, width))
        story.append(Spacer(1, 0.3 * cm))
    else:
        story.append(Paragraph("Fotos de referencia", H2))
        story.append(Paragraph("Sin fotos de referencia.", SMALL))
    
    # --- FIRMAS ---
    story += [Spacer(1, 1.2 * cm),
              Table([["Firma del cliente: ______________________", "Firma del joyero: ______________________"]],
                    colWidths=[width / 2] * 2, style=[("FONTSIZE", (0, 0), (-1, -1), 9), ("TEXTCOLOR", (0, 0), (-1, -1), MUTED)])]
    
    doc.build(story)
    return buf.getvalue()


@router.get("/orders/{order_id}/pdf")
async def order_pdf(order_id: str, tz: str = Query("America/Mexico_City"), user=Depends(current_user)):
    o = enrich_order(await get_order_or_404(order_id))
    if not can_work_on(user, o):
        raise HTTPException(403, "Este trabajo no está asignado a ti ni a tu departamento")
    
    is_staff = user.get("role") in ("admin", "ventas")
    
    try:
        zone = ZoneInfo(tz)
    except Exception:
        zone = ZoneInfo("America/Mexico_City")
        
    photos = [p for p in await asyncio.gather(*(load_photo(f["path"]) for f in o["fotos"][:12])) if p]
    
    pdf = await asyncio.to_thread(build_pdf, o, photos, zone, MANDALA, await get_settings(), is_staff)
    
    base = re.sub(r"[^A-Za-z0-9_-]+", "_", unicodedata.normalize("NFKD", o["cliente"]).encode("ascii", "ignore").decode()).strip("_")
    name = f"orden_{base or 'pedido'}_{o['id'][:8]}.pdf"
    
    return Response(pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})
