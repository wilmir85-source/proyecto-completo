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
from core import logger, get_object, current_user, enrich_order, parse_dt, shrink_image, can_work_on, ROUTE_TAG_RX
from routes_orders import get_order_or_404
from routes_settings import get_settings

router = APIRouter(prefix="/api")

MAX_PX = 1000
JPEG_QUALITY = 70
GOLD = colors.HexColor("#B45309")
GOLD_BRAND = colors.HexColor("#c5a572")
INK = colors.HexColor("#18181B")
MUTED = colors.HexColor("#71717A")
LIGHT_GRAY = colors.HexColor("#999999")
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
FOOTER_TITLE = ParagraphStyle("footer_title", fontName="Helvetica-Bold", fontSize=11, textColor=GOLD_BRAND, leading=14, alignment=1)
FOOTER_SUB = ParagraphStyle("footer_sub", fontName="Helvetica", fontSize=9, textColor=MUTED, leading=11, alignment=1)
FOOTER_LEGAL = ParagraphStyle("footer_legal", fontName="Helvetica", fontSize=8, textColor=LIGHT_GRAY, leading=10, alignment=1)
THANKS = ParagraphStyle("thanks", fontName="Helvetica-Oblique", fontSize=11, textColor=GOLD_BRAND, leading=14, alignment=1)

MANDALA = (Path(__file__).parent / "assets" / "mandala.png").read_bytes()

SUBTIPOS_LABELS = {
    "diseno_3d_stl": "Archivo STL (envío digital)",
    "diseno_3d_solo_cera": "Diseño 3D solo cera",
    "diseno_3d_molde_cera": "Diseño 3D molde con cera",
    "diseno_3d_resina_casteable": "Resina casteable",
    "diseno_3d_resina_estandar": "Resina estándar",
    "diseno_3d_personalizado": "Personalizado para producción",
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


SPEC_TITLE = ParagraphStyle("spec_t", fontName="Helvetica-Bold", fontSize=15, textColor=colors.HexColor("#922B21"), leading=19)
SPEC_DESC = ParagraphStyle("spec_d", fontName="Helvetica-Bold", fontSize=14, textColor=colors.black, leading=20)
SPEC_BODY = ParagraphStyle("spec_b", fontName="Helvetica", fontSize=13, textColor=colors.black, leading=19)


def clean_notes(n):
    return ROUTE_TAG_RX.sub("", n or "").strip()


def client_specs_box(o, width):
    rows = [Paragraph("ESPECIFICACIONES DEL CLIENTE", SPEC_TITLE)]
    if o.get("descripcion"):
        rows.append(Paragraph(esc(o["descripcion"]), SPEC_DESC))
    peso = f"{o['peso_metal']} g" if o.get("peso_metal") else None
    for k, v in [("Metal", o.get("metal")), ("Piedra", o.get("piedra")), ("Cantidad de piedras", o.get("cantidad_piedras")),
                 ("Medida / talla", o.get("medida_talla")), ("Peso", peso), ("Grabado", o.get("grabado"))]:
        if v not in (None, ""):
            rows.append(Paragraph(f"<b>{k}:</b> {esc(v)}", SPEC_BODY))
    notas = clean_notes(o.get("notas"))
    if notas:
        rows.append(Paragraph(f"<b>Notas:</b> {esc(notas).replace(chr(10), '<br/>')}", SPEC_BODY))
    ruta = enrich_order(dict(o)).get("ruta")
    if ruta:
        rows.append(Paragraph(f"<b>RUTA:</b> {esc(' > '.join(ruta))}", SPEC_BODY))
    t = Table([[r] for r in rows], colWidths=[width])
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FFF3B0")),
                           ("LINEBEFORE", (0, 0), (0, -1), 5, colors.HexColor("#C0392B")),
                           ("LEFTPADDING", (0, 0), (-1, -1), 14), ("RIGHTPADDING", (0, 0), (-1, -1), 12),
                           ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                           ("TOPPADDING", (0, 0), (-1, 0), 12), ("BOTTOMPADDING", (0, -1), (-1, -1), 12)]))
    return t


def draw_footer(canvas, doc, logo_data, is_receipt=False):
    """Dibuja el footer con logo y marca en cada página."""
    canvas.saveState()
    width, height = letter
    footer_y = 1.8 * cm
    logo_size = 1.5 * cm
    
    # Línea dorada separadora
    canvas.setStrokeColor(GOLD_BRAND)
    canvas.setLineWidth(0.5)
    canvas.line(doc.leftMargin, footer_y + logo_size + 0.3 * cm, width - doc.rightMargin, footer_y + logo_size + 0.3 * cm)
    
    # Logo centrado
    if logo_data:
        try:
            logo = Image(io.BytesIO(logo_data), width=logo_size, height=logo_size, kind="proportional")
            logo.drawOn(canvas, (width / 2) - (logo_size / 2), footer_y + 0.2 * cm)
        except Exception as e:
            logger.error(f"Footer logo draw failed: {e}")
    
    # Textos centrados
    text_y = footer_y
    canvas.setFont("Helvetica-Bold", 11)
    canvas.setFillColor(GOLD_BRAND)
    canvas.drawCentredString(width / 2, text_y, "Desarrollado por Mundo de Joyas")
    
    text_y -= 0.35 * cm
    canvas.setFont("Helvetica", 9)
    canvas.setFillColor(MUTED)
    canvas.drawCentredString(width / 2, text_y, "JARVIS · IA")
    
    text_y -= 0.35 * cm
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(LIGHT_GRAY)
    canvas.drawCentredString(width / 2, text_y, "Documento generado por Mundo de Joyas")
    
    text_y -= 0.3 * cm
    canvas.drawCentredString(width / 2, text_y, "Guatemala")
    
    # Si es recibo, agregar "Gracias por su preferencia"
    if is_receipt:
        thanks_y = footer_y + logo_size + 0.6 * cm
        canvas.setFont("Helvetica-Oblique", 10)
        canvas.setFillColor(GOLD_BRAND)
        canvas.drawCentredString(width / 2, thanks_y, "Gracias por su preferencia")
    
    canvas.restoreState()


def build_pdf(o, photos, tz, logo_data, negocio, is_staff) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, leftMargin=1.6 * cm, rightMargin=1.6 * cm,
                            topMargin=1.4 * cm, bottomMargin=4.2 * cm, title=f"Orden {o['id'][:8].upper()}")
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
    
    story = [head, Spacer(1, 0.35 * cm), client_specs_box(o, width),
             Paragraph("Datos del cliente", H2),
             kv_table([("Nombre", o.get("cliente")), ("Teléfono", o.get("telefono_cliente"))], [4 * cm, width - 4 * cm]),
             Paragraph("Detalles del trabajo", H2),
             kv_table([("Tipo de trabajo", o.get("tipo")), ("Descripción de la pieza", o.get("descripcion")), ("Metal", o.get("metal")),
                       ("Peso del metal", peso), ("Tipo de piedra", o.get("piedra")),
                       ("Joyero asignado", o.get("asignado_nombre")), ("Progreso", f"{o.get('progreso', 0)}%"),
                       ("Notas", clean_notes(o.get("notas")))], [4 * cm, width - 4 * cm])]

    info = enrich_order(dict(o))
    if info.get("ruta"):
        resina = {"castable": "RESINA CASTABLE (para fundición)", "standard": "RESINA STANDARD (para molde/cera)"}.get(info.get("resina"))
        story += [Paragraph("Ruta de producción", H2),
                  kv_table([("Tipo de trabajo", info.get("tipo_trabajo_label")), ("Ruta", " → ".join(info["ruta"])),
                            ("Paso actual", info.get("paso_actual")), ("Resina en Diseño 3D", resina)], [4 * cm, width - 4 * cm])]
    specs = [("Correo del cliente", o.get("correo_cliente")), ("Cantidad de piedras", o.get("cantidad_piedras")),
             ("Medida / talla", o.get("medida_talla")), ("Grabado", o.get("grabado"))]
    if is_staff:
        specs.append(("Método de pago del anticipo", o.get("metodo_pago_anticipo")))
    specs = [(k, v) for k, v in specs if v not in (None, "")]
    if specs:
        story += [Paragraph("Especificaciones técnicas", H2), kv_table(specs, [4 * cm, width - 4 * cm])]

    # --- SECCIÓN FINANCIERA (Solo para Admin y Ventas) ---
    if is_staff:
        total = float(o.get("precio") or 0)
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
    
    # ❌ FIRMAS ELIMINADAS (documentos digitales automáticos)
    
    doc.build(story, onFirstPage=lambda c, d: draw_footer(c, d, logo_data, is_receipt=False),
              onLaterPages=lambda c, d: draw_footer(c, d, logo_data, is_receipt=False))
    return buf.getvalue()


def build_receipt_pdf(o, photos, tz, logo_data, negocio, is_staff) -> bytes:
    """Genera PDF de recibo/comprobante de entrega con footer especial."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, leftMargin=1.6 * cm, rightMargin=1.6 * cm,
                            topMargin=1.4 * cm, bottomMargin=4.2 * cm, title=f"Recibo {o['id'][:8].upper()}")
    width = doc.width
    logo = Image(io.BytesIO(logo_data), width=1.8 * cm, height=1.8 * cm, kind="proportional") if logo_data else ""
    
    head = Table([[logo, [Paragraph(esc(negocio.get("nombre")), SMALL), Paragraph("Recibo de Entrega", H1),
                          Paragraph(f"Pedido #{o['id'][:8].upper()} · Entregado {fmt(o.get('updated_at'), tz)}", SMALL)],
                   [Paragraph(f"<b>Cliente</b><br/>{esc(o.get('cliente'))}", BODY)]]],
                 colWidths=[2.2 * cm, width - 7.2 * cm, 5 * cm])
    
    head.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LINEBELOW", (0, 0), (-1, 0), 1.2, GOLD),
                              ("BOTTOMPADDING", (0, 0), (-1, -1), 10)]))
    
    story = [head, Spacer(1, 0.35 * cm)]
    
    # Datos del pedido
    story.append(Paragraph("Detalles del pedido", H2))
    story.append(kv_table([("Cliente", o.get("cliente")), ("Teléfono", o.get("telefono_cliente")),
                           ("Tipo de trabajo", o.get("tipo")), ("Descripción", o.get("descripcion"))],
                          [4 * cm, width - 4 * cm]))
    
    # Sección financiera
    if is_staff:
        total = float(o.get("precio") or 0)
        abonado = o.get("abonado", 0)
        saldo = o.get("saldo", 0)
        story.append(Paragraph("Estado de cuenta", H2))
        story.append(kv_table([("Total", f"Q{total:,.2f}"), ("Abonado", f"Q{abonado:,.2f}"),
                               ("Saldo", f"Q{saldo:,.2f}")], [4 * cm, width - 4 * cm]))
    
    # Fotos
    if photos:
        story.append(Paragraph("📸 Fotos de referencia", H2))
        story.append(photo_grid(photos, width))
    
    # ❌ FIRMAS ELIMINADAS
    
    doc.build(story, onFirstPage=lambda c, d: draw_footer(c, d, logo_data, is_receipt=True),
              onLaterPages=lambda c, d: draw_footer(c, d, logo_data, is_receipt=True))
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


@router.get("/orders/{order_id}/receipt")
async def order_receipt(order_id: str, tz: str = Query("America/Mexico_City"), user=Depends(current_user)):
    """Genera recibo/comprobante de entrega."""
    o = enrich_order(await get_order_or_404(order_id))
    if not can_work_on(user, o):
        raise HTTPException(403, "Este trabajo no está asignado a ti ni a tu departamento")
    
    is_staff = user.get("role") in ("admin", "ventas")
    
    try:
        zone = ZoneInfo(tz)
    except Exception:
        zone = ZoneInfo("America/Mexico_City")
        
    photos = [p for p in await asyncio.gather(*(load_photo(f["path"]) for f in o["fotos"][:12])) if p]
    
    pdf = await asyncio.to_thread(build_receipt_pdf, o, photos, zone, MANDALA, await get_settings(), is_staff)
    
    base = re.sub(r"[^A-Za-z0-9_-]+", "_", unicodedata.normalize("NFKD", o["cliente"]).encode("ascii", "ignore").decode()).strip("_")
    name = f"recibo_{base or 'pedido'}_{o['id'][:8]}.pdf"
    
    return Response(pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})
