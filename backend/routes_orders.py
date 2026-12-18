import asyncio
import cloudinary
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, UploadFile, File, Query
from fastapi.responses import Response, RedirectResponse
from pydantic import BaseModel, Field
from pymongo import ReturnDocument
from datetime import datetime, timezone, timedelta
from core import (db, logger, APP_NAME, ALLOWED_IMAGE_TYPES, MAX_PHOTO_BYTES, put_object, get_object, now_iso, shrink_image,
                  new_id, check_stage, check_tipo, enrich_order, check_work_type, route_steps, current_step, step_stage, with_route_tag, WORK_ROUTES, current_user, require_roles, is_staff, can_work_on, decode_token, hide_money)
from order_events import notify_order, deliver_to, run_bg
from core import (parse_dt, STAFF_ROLES, stage_depts, WORK_CATEGORY, GRABADO_TYPES, LEGACY_ROUTES, OLD_ROUTE_STEPS,
                  MIGRATE_CODES, MIGRATE_STAGES, STAGE_DEPTS, resin_of)

router = APIRouter(prefix="/api")
STAFF = require_roles("admin", "ventas")
WORKER_FIELDS = {"stage", "progreso", "notas"}
IMPORT_DEPT = "Importación de máquinas"
LEGACY_IMPORT_STEPS = ["Comprada (USA)", "En Bodega USA", "En Vuelo a GT", "En Aduana (GT)", "Lista en Taller", "Entregada al Cliente"]
LEGACY_IMPORT_STAGE = {"Lista en Taller": "Terminado", "Entregada al Cliente": "Entregado"}


def is_import(o: dict) -> bool:
    return o.get("tipo_trabajo") == "importacion" or o.get("tipo") == IMPORT_DEPT

SUBTIPOS_DISENO_VALIDOS = ["solo_cera", "con_molde", "resina_estandar", "resina_castable"]

SUBTIPOS_DISENO_VALIDOS = ["solo_cera", "con_molde", "resina_estandar", "resina_castable"]


class OrderIn(BaseModel):
    cliente: str
    descripcion: str
    stage: str = "Ventas"
    precio: Optional[float] = 0
    fecha_entrega: Optional[str] = None
    notas: Optional[str] = ""
    telefono_cliente: Optional[str] = ""
    asignado_a: Optional[str] = None
    cliente_id: Optional[str] = None
    metal: Optional[str] = ""
    peso_metal: Optional[float] = Field(default=None, ge=0)
    piedra: Optional[str] = ""
    tipo: Optional[str] = "Fabricación"
    tipo_trabajo: Optional[str] = None
    correo_cliente: Optional[str] = Field(default=None, max_length=160)
    cantidad_piedras: Optional[int] = Field(default=None, ge=0)
    medida_talla: Optional[str] = Field(default=None, max_length=60)
    grabado: Optional[str] = Field(default=None, max_length=200)
    metodo_pago_anticipo: Optional[str] = Field(default=None, max_length=40)
    anticipo: Optional[float] = Field(default=None, ge=0)
    proveedor: Optional[str] = Field(default=None, max_length=120)
    requiere_grabado: Optional[bool] = None
    notas_grabado: Optional[str] = Field(default=None, max_length=500)
    costo_estimado: Optional[float] = Field(default=None, ge=0)
    fecha_llegada_estimada: Optional[str] = None


class OrderUpdate(BaseModel):
    cliente: Optional[str] = None
    descripcion: Optional[str] = None
    stage: Optional[str] = None
    precio: Optional[float] = None
    fecha_entrega: Optional[str] = None
    notas: Optional[str] = None
    telefono_cliente: Optional[str] = None
    asignado_a: Optional[str] = None
    progreso: Optional[int] = Field(default=None, ge=0, le=100)
    metal: Optional[str] = None
    peso_metal: Optional[float] = Field(default=None, ge=0)
    piedra: Optional[str] = None
    tipo: Optional[str] = None
    tipo_trabajo: Optional[str] = None
    correo_cliente: Optional[str] = Field(default=None, max_length=160)
    cantidad_piedras: Optional[int] = Field(default=None, ge=0)
    medida_talla: Optional[str] = Field(default=None, max_length=60)
    grabado: Optional[str] = Field(default=None, max_length=200)
    metodo_pago_anticipo: Optional[str] = Field(default=None, max_length=40)
    import_status: Optional[str] = Field(default=None, max_length=40)
    proveedor: Optional[str] = Field(default=None, max_length=120)
    requiere_grabado: Optional[bool] = None
    notas_grabado: Optional[str] = Field(default=None, max_length=500)
    costo_estimado: Optional[float] = Field(default=None, ge=0)
    fecha_llegada_estimada: Optional[str] = None


class AbonoIn(BaseModel):
    monto: float = Field(gt=0)
    nota: Optional[str] = ""


class NotaIn(BaseModel):
    texto: str = Field(min_length=1)


class MotivoIn(BaseModel):
    motivo: str = Field(min_length=2, max_length=300)


class AvanzarIn(BaseModel):
    destino: Optional[str] = None


class RegresarIn(BaseModel):
    motivo: str = Field(min_length=2, max_length=300)
    destino: str


def log_entry(user, accion):
    return {"id": new_id(), "fecha": now_iso(), "usuario": user["name"], "usuario_id": user["id"], "accion": accion}


async def assignee_name(user_id):
    if not user_id:
        return None
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "name": 1})
    if not u:
        raise HTTPException(400, "Trabajador no encontrado")
    return u["name"]


async def get_order_or_404(order_id):
    o = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not o:
        raise HTTPException(404, "Pedido no encontrado")
    return o


async def op_create_order(data: dict, user) -> dict:
    check_stage(data.get("stage"))
    check_tipo(data.get("tipo"))
    check_work_type(data.get("tipo_trabajo"))
    anticipo = data.pop("anticipo", None) or 0
    steps = WORK_ROUTES[data["tipo_trabajo"]][1] if data.get("tipo_trabajo") else None
    if steps:
        data.update({"stage": "Ventas", "paso": 0, "es_castable": resin_of(data["tipo_trabajo"]) == "castable", "ruta_v": 2,
                     "notas": with_route_tag(data.get("notas"), steps)})
    if data.get("tipo_trabajo") not in GRABADO_TYPES:
        data.pop("requiere_grabado", None)
        data.pop("notas_grabado", None)
    
    if data.get("tipo") == "Diseño con molde" and data.get("sub_tipo_3d"):
        if data["sub_tipo_3d"] not in SUBTIPOS_DISENO_VALIDOS:
            raise HTTPException(400, f"sub_tipo_3d inválido. Opciones: {', '.join(SUBTIPOS_DISENO_VALIDOS)}")
    
    counter = await db.counters.find_one_and_update(
        {"_id": "order_folio"},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER
    )
    folio = f"MJ-{counter['seq']:04d}"
    
    order = {
        **data, 
        "id": new_id(), 
        "folio": folio, 
        "fotos": [], 
        "progreso": 0, 
        "creado_por": user["name"],
        "asignado_nombre": await assignee_name(data.get("asignado_a")),
        "abonos": [{"id": new_id(), "monto": round(anticipo, 2), "nota": f"Anticipo ({data.get('metodo_pago_anticipo') or 'sin método'})",
                    "fecha": now_iso(), "registrado_por": user["name"]}] if anticipo > 0 else [],
        "historial": [log_entry(user, "Pedido creado" + (f" · Ruta: {' → '.join(steps)}" if steps else ""))], 
        "created_at": now_iso(), 
        "updated_at": now_iso()
    }
    await db.orders.insert_one(order)
    order.pop("_id", None)
    
    first = step_stage(steps[1]) if steps and len(steps) > 1 else None
    if is_import(order):
        etapa = f"{steps[0]} (sigue: {steps[1]})" if steps else order.get("stage")
        notify_order(order, "importacion", f"📦 Nueva importación {folio}: {order['descripcion']} - Etapa: {etapa}", user["id"],
                     dept=IMPORT_DEPT, assigned=order.get("asignado_a"), include_actor=True)
    else:
        notify_order(order, "creado", f"🆕 Nuevo pedido creado: {folio} - {order['cliente']}", user["id"],
                     dept=first, assigned=order.get("asignado_a"), include_actor=True)
    
    return enrich_order(order)


async def op_update_order(order_id: str, update: dict, user, label: str = None) -> dict:
    order = await get_order_or_404(order_id)
    if not can_work_on(user, order):
        raise HTTPException(403, "Este trabajo no está asignado a ti ni a tu departamento")
    if not is_staff(user) and set(update) - WORKER_FIELDS:
        raise HTTPException(403, "Solo puedes actualizar etapa, progreso y notas")
    check_stage(update.get("stage"))
    check_tipo(update.get("tipo"))
    check_work_type(update.get("tipo_trabajo"))
    logs = []

    if update.get("tipo_trabajo") and update["tipo_trabajo"] != order.get("tipo_trabajo"):
        steps = WORK_ROUTES[update["tipo_trabajo"]][1]
        etapas = [step_stage(s) for s in steps]
        stage = update.get("stage") or order.get("stage")
        if stage not in etapas:
            stage = "Ventas"
        update.update({"stage": stage, "paso": etapas.index(stage), "es_castable": resin_of(update["tipo_trabajo"]) == "castable", "ruta_v": 2,
                       "notas": with_route_tag(update.get("notas", order.get("notas")), steps)})
        logs.append(log_entry(user, f"Tipo de trabajo: {WORK_ROUTES[update['tipo_trabajo']][0]} · Ruta: {' → '.join(steps)}"))
    elif route_steps(order):
        steps = route_steps(order)
        update.pop("progreso", None)
        new_stage = update.get("stage")
        if new_stage and new_stage != order.get("stage"):
            if new_stage == "Entregado" and not is_staff(user):
                raise HTTPException(403, "Solo administración o ventas pueden cerrar el pedido al cliente")
            if new_stage == "Entregado" and order.get("stage") != "Terminado":
                raise HTTPException(400, "Solo se puede entregar al cliente un pedido Terminado")
            etapas = [step_stage(s) for s in steps]
            if new_stage not in etapas:
                raise HTTPException(400, f"{new_stage} no es parte de la ruta de este pedido")
            cur = current_step(order, steps)
            nxt = next((i for i in range(cur + 1, len(steps)) if etapas[i] == new_stage), None)
            if nxt is None:
                raise HTTPException(400, "No se puede regresar manualmente. Usa el botón «Regresar / Pieza arruinada».")
            update["paso"] = nxt
    elif is_import(order) and update.get("import_status") in LEGACY_IMPORT_STEPS and "stage" not in update:
        imp = update["import_status"]
        update["stage"] = LEGACY_IMPORT_STAGE.get(imp, IMPORT_DEPT)
        update["progreso"] = round((LEGACY_IMPORT_STEPS.index(imp) + 1) * 100 / len(LEGACY_IMPORT_STEPS))
        label = label or imp

    if "stage" in update and update["stage"] != order.get("stage"):
        logs.append(log_entry(user, f"Movió de {order.get('stage')} a {update['stage']}"))
        if update["stage"] in ["Terminado", "Entregado"]:
            update["progreso"] = 100
            saldo = enrich_order(dict(order))["saldo"]
            if saldo > 0:
                logs.append(log_entry(user, f"⚠ Terminado/Entregado con SALDO PENDIENTE de Q{saldo:,.2f}"))
                
    if "asignado_a" in update and update["asignado_a"] != order.get("asignado_a"):
        update["asignado_nombre"] = await assignee_name(update["asignado_a"])
        logs.append(log_entry(user, f"Asignó a {update['asignado_nombre']}"))
    if "progreso" in update and update["progreso"] != order.get("progreso"):
        logs.append(log_entry(user, f"Progreso {update['progreso']}%"))
        
    update["updated_at"] = now_iso()
    ops = {"$set": update}
    if logs:
        ops["$push"] = {"historial": {"$each": logs}}
    await db.orders.update_one({"id": order_id}, ops)
    
    nuevo = update.get("stage")
    if nuevo and nuevo != order.get("stage"):
        folio, cliente = order.get("folio") or "S/N", order.get("cliente")
        if nuevo == "Entregado":
            notify_order(order, "entregado", f"✅ {folio} entregado al cliente: {cliente}", user["id"])
        elif is_import(order):
            aviso = " — avisa al cliente por WhatsApp" if (label or nuevo) in ("Lista en Taller", "Terminado") else ""
            notify_order(order, "importacion", f"📦 Importación {folio} avanzó a {label or nuevo}{aviso}", user["id"], dept=IMPORT_DEPT,
                         assigned=update.get("asignado_a", order.get("asignado_a")))
        else:
            notify_order(order, "avance", f"📌 {folio} avanzó a {nuevo}: {cliente}", user["id"], dept=nuevo,
                         assigned=update.get("asignado_a", order.get("asignado_a")))
    
    imp = update.get("import_status")
    if imp and imp != order.get("import_status") and not (nuevo and nuevo != order.get("stage")):
        aviso = " — avisa al cliente por WhatsApp" if imp == "Lista en Taller" else ""
        notify_order(order, "importacion", f"📦 Importación {order.get('folio') or 'S/N'} avanzó a {imp}{aviso}", user["id"],
                     dept=IMPORT_DEPT, assigned=order.get("asignado_a"))
    return enrich_order(await get_order_or_404(order_id))


async def op_add_abono(order_id: str, monto: float, nota: str, user) -> dict:
    await get_order_or_404(order_id)
    abono = {"id": new_id(), "monto": round(monto, 2), "nota": nota or "", "fecha": now_iso(), "registrado_por": user["name"]}
    await db.orders.update_one({"id": order_id}, {"$push": {"abonos": abono, "historial": log_entry(user, f"Abono Q{monto:,.2f}")},
                                                  "$set": {"updated_at": now_iso()}})
    return enrich_order(await get_order_or_404(order_id))


# ---------- Pedidos atrasados ----------
def step_label(o: dict) -> str:
    steps = route_steps(o)
    return steps[current_step(o, steps)] if steps else o.get("stage")


async def overdue_orders() -> list:
    now = datetime.now(timezone.utc)
    orders = await db.orders.find({"is_archived": {"$ne": True}, "stage": {"$nin": ["Terminado", "Entregado", "Cancelado"]},
                                   "fecha_entrega": {"$nin": [None, ""]}}, {"_id": 0, "historial": 0}).to_list(2000)
    return [o for o in orders if (d := parse_dt(o.get("fecha_entrega"))) and d < now]


async def check_overdue_orders() -> int:
    """Avisa (1 vez al día por pedido) al asignado, a su departamento y a admin/ventas."""
    await db.overdue_alerts.create_index([("order_id", 1), ("fecha", 1)], unique=True)
    now = datetime.now(timezone.utc)
    hoy = now.date().isoformat()
    staff = await db.users.find({"role": {"$in": list(STAFF_ROLES)}, "activo": {"$ne": False}}, {"_id": 0, "id": 1}).to_list(300)
    sent = 0
    for o in await overdue_orders():
        r = await db.overdue_alerts.update_one({"order_id": o["id"], "fecha": hoy}, {"$setOnInsert": {"created_at": now_iso()}}, upsert=True)
        if not r.upserted_id:
            continue
        dept_users = await db.users.find({"departamento": {"$in": stage_depts(o.get("stage"))}, "activo": {"$ne": False}}, {"_id": 0, "id": 1}).to_list(300)
        ids = list(dict.fromkeys([i for i in [o.get("asignado_a")] if i] + [u["id"] for u in dept_users] + [u["id"] for u in staff]))
        dias = max((now - parse_dt(o["fecha_entrega"])).days, 1)
        msg = (f"⚠️ Tu pedido {o.get('folio') or 'S/N'} está atrasado {dias} {'día' if dias == 1 else 'días'} en {step_label(o)}. "
               f"Responsable: {o.get('asignado_nombre') or 'Sin asignar'}.")
        try:
            await deliver_to(ids, "atrasado", "Pedido atrasado", msg, f"/pedidos?pedido={o['id']}", o["id"])
        except Exception:
            await db.overdue_alerts.delete_one({"order_id": o["id"], "fecha": hoy})
            raise
        sent += 1
    return sent + await check_late_imports()


ARRIVED = ("Lista en Taller", "Entregado", "Entregada al Cliente")


def import_step(o: dict) -> str:
    return step_label(o) if route_steps(o) else (o.get("import_status") or "Comprada (USA)")


async def check_late_imports() -> int:
    """Avisa a admin (1 vez al día) por cada importación que pasó su llegada estimada y no ha llegado al taller."""
    now = datetime.now(timezone.utc)
    hoy = now.date().isoformat()
    admins = [u["id"] for u in await db.users.find({"role": "admin", "activo": {"$ne": False}}, {"_id": 0, "id": 1}).to_list(50)]
    orders = await db.orders.find({"is_archived": {"$ne": True}, "fecha_llegada_estimada": {"$nin": [None, ""]},
                                   "stage": {"$nin": ["Terminado", "Entregado"]},
                                   "$or": [{"tipo_trabajo": "importacion"}, {"tipo": IMPORT_DEPT}]}, {"_id": 0, "historial": 0}).to_list(500)
    sent = 0
    for o in orders:
        d = parse_dt(o["fecha_llegada_estimada"])
        paso = import_step(o)
        if not d or now < d + timedelta(hours=12) or paso in ARRIVED:
            continue
        r = await db.overdue_alerts.update_one({"order_id": f"import:{o['id']}", "fecha": hoy}, {"$setOnInsert": {"created_at": now_iso()}}, upsert=True)
        if not r.upserted_id:
            continue
        dias = max((now - d).days, 1)
        msg = (f"🛬 La importación {o.get('folio') or 'S/N'} ({o.get('descripcion')}) debía llegar el {d.strftime('%d/%m/%Y')} "
               f"y sigue en {paso}: {dias} {'día' if dias == 1 else 'días'} de retraso."
               + (f" Proveedor: {o['proveedor']}." if o.get("proveedor") else ""))
        try:
            await deliver_to(admins, "importacion", "Importación retrasada", msg, f"/pedidos?pedido={o['id']}", o["id"])
        except Exception:
            await db.overdue_alerts.delete_one({"order_id": f"import:{o['id']}", "fecha": hoy})
            raise
        sent += 1
    return sent


@router.post("/orders/{order_id}/reabrir")
async def reopen_order(order_id: str, user=Depends(STAFF)):
    order = await get_order_or_404(order_id)
    if order.get("stage") != "Entregado":
        raise HTTPException(400, "Solo se puede reabrir un pedido entregado")
    await db.orders.update_one({"id": order_id}, {"$set": {"stage": "Ventas", "paso": 0, "progreso": 0, "import_status": None, "updated_at": now_iso()},
                                                  "$push": {"historial": log_entry(user, "🔄 Pedido reabierto: regresa a Ventas")}})
    return hide_money(enrich_order(await get_order_or_404(order_id)), user)


@router.post("/orders/{order_id}/aviso-llegada")
async def mark_arrival_notice(order_id: str, user=Depends(STAFF)):
    order = await get_order_or_404(order_id)
    if not is_import(order):
        raise HTTPException(400, "Este pedido no es una importación")
    await db.orders.update_one({"id": order_id}, {"$set": {"aviso_llegada_at": now_iso(), "updated_at": now_iso()},
                                                  "$push": {"historial": log_entry(user, "📲 Aviso de llegada enviado al cliente por WhatsApp")}})
    return enrich_order(await get_order_or_404(order_id))


async def _safe_overdue_check():
    try:
        await check_overdue_orders()
    except Exception as e:
        logger.error(f"Error revisando atrasados: {e}")


def overdue_check_bg():
    run_bg(_safe_overdue_check())


def my_depts(user) -> set:
    d = user.get("departamento")
    return set(d) if isinstance(d, list) else ({d} if d else set())


@router.post("/orders/overdue/check")
async def overdue_check(user=Depends(current_user)):
    await _safe_overdue_check()
    depts = my_depts(user)
    mine = [o for o in await overdue_orders() if o.get("asignado_a") == user["id"] or (depts & set(stage_depts(o.get("stage"))))]
    return {"mios": len(mine), "pedidos": [{"id": o["id"], "folio": o.get("folio"), "etapa": step_label(o)} for o in mine]}


# ---------- Mapa de rutas y migración ----------
GROUP_3D = "Diseño 3D"


@router.get("/work-routes")
async def work_routes(user=Depends(current_user)):
    types = [{"code": c, "label": lbl, "steps": steps, "group": GROUP_3D if c.startswith("diseno_3d_") else None,
              "categoria": WORK_CATEGORY.get(c), "resina": resin_of(c), "grabado": c in GRABADO_TYPES}
             for c, (lbl, steps) in WORK_ROUTES.items()]
    legacy = [{"code": c, "label": lbl, "steps": steps} for c, (lbl, steps) in LEGACY_ROUTES.items()]
    return {"types": types, "legacy": legacy, "stage_depts": STAGE_DEPTS}


async def migrate_work_types() -> int:
    """Pasa pedidos con tipo_trabajo antiguo a los códigos nuevos; los que no encajan quedan con su ruta anterior."""
    moved = 0
    async for o in db.orders.find({"tipo_trabajo": {"$in": list(OLD_ROUTE_STEPS) + [k for k in MIGRATE_CODES if k in LEGACY_ROUTES]},
                                   "ruta_v": {"$ne": 2}}, {"_id": 0, "historial": 0}):
        code = o["tipo_trabajo"]
        new_code = MIGRATE_CODES[code]
        steps = WORK_ROUTES[new_code][1]
        stage = MIGRATE_STAGES.get(o.get("stage"), o.get("stage"))
        idx = next((i for i, s in enumerate(steps) if step_stage(s) == stage), None)
        if idx is None:
            upd = {"tipo_trabajo": "ceras_legacy"} if code == "ceras" else {}
            await db.orders.update_one({"id": o["id"]}, {"$set": {**upd, "ruta_v": 2}})
            continue
        await db.orders.update_one({"id": o["id"]}, {"$set": {"tipo_trabajo": new_code, "stage": stage, "paso": idx, "ruta_v": 2,
                                                             "notas": with_route_tag(o.get("notas", ""), steps)}})
        moved += 1
    if moved:
        logger.info(f"Rutas migradas al mapa nuevo: {moved} pedidos")
    return moved


# ---------- Routes ----------
@router.get("/orders")
async def list_orders(mine: bool = False, user=Depends(current_user)):
    query = {"is_archived": {"$ne": True}}
    orders = await db.orders.find(query, {"_id": 0}).sort("created_at", -1).to_list(2000)
    if mine:
        depts = my_depts(user)
        orders = [o for o in orders if o.get("asignado_a") == user["id"] or (depts & set(stage_depts(o.get("stage"))))]
    
    return [hide_money(enrich_order(o), user) for o in orders]


@router.get("/orders/archived")
async def list_archived_orders(user=Depends(STAFF)):
    orders = await db.orders.find({"is_archived": True}, {"_id": 0}).sort("archived_at", -1).to_list(2000)
    return [enrich_order(o) for o in orders]


@router.get("/orders/cleanup-photos")
async def cleanup_photos():
    hace_30_dias = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
    orders = await db.orders.find({"created_at": {"$lt": hace_30_dias}}).to_list(1000)
    deleted_count = 0
    
    for o in orders:
        for foto in o.get("fotos", []):
            try:
                path = foto["path"]
                public_id = path.rsplit('.', 1)[0] if '.' in path else path
                cloudinary.uploader.destroy(public_id)
                deleted_count += 1
            except Exception as e:
                logger.error(f"Error borrando foto de Cloudinary: {e}")
        
        if o.get("fotos"):
            await db.orders.update_one({"id": o["id"]}, {"$set": {"fotos": []}})
            
    return {"ok": True, "deleted_photos": deleted_count, "message": f"Se limpiaron fotos de {len(orders)} pedidos viejos."}


@router.get("/orders/cleanup-archive")
async def cleanup_archive():
    hace_30_dias = datetime.now(timezone.utc) - timedelta(days=30)
    fecha_limite = hace_30_dias.isoformat()
    
    result = await db.orders.delete_many({
        "is_archived": True,
        "archived_at": {"$lt": fecha_limite}
    })
    return {"ok": True, "deleted_count": result.deleted_count}


@router.post("/orders")
async def create_order(payload: OrderIn, user=Depends(STAFF)):
    return await op_create_order(payload.model_dump(), user)


@router.patch("/orders/{order_id}")
async def update_order(order_id: str, payload: OrderUpdate, user=Depends(current_user)):
    update = payload.model_dump(exclude_unset=True)
    update = {k: v for k, v in update.items() if v is not None or k in ("asignado_a", "peso_metal", "fecha_entrega", "es_castable", "sub_tipo_3d", "requiere_anticipo")}
    return hide_money(await op_update_order(order_id, update, user), user)


async def load_workable(order_id, user):
    order = await get_order_or_404(order_id)
    if not can_work_on(user, order):
        raise HTTPException(403, "Este trabajo no está asignado a ti ni a tu departamento")
    return order


async def save_step(order_id, sets, log, user):
    await db.orders.update_one({"id": order_id}, {"$set": {**sets, "updated_at": now_iso()}, "$push": {"historial": log_entry(user, log)}})
    return hide_money(enrich_order(await get_order_or_404(order_id)), user)


@router.post("/orders/{order_id}/avanzar")
async def advance_order(order_id: str, payload: AvanzarIn, user=Depends(current_user)):
    order = await load_workable(order_id, user)
    if order.get("pausa"):
        raise HTTPException(400, "El trabajo está pausado. Reanúdalo antes de enviarlo.")
    steps = route_steps(order)
    if not steps:
        if not payload.destino or payload.destino == order.get("stage"):
            raise HTTPException(400, "Elige a qué etapa se envía")
        return hide_money(await op_update_order(order_id, {"stage": payload.destino}, user), user)
    cur = current_step(order, steps)
    if order.get("stage") == "Terminado" or cur + 1 >= len(steps):
        raise HTTPException(400, "Este pedido ya está terminado")
    nxt = steps[cur + 1]
    if step_stage(nxt) != order.get("stage"):
        return hide_money(await op_update_order(order_id, {"stage": step_stage(nxt)}, user, label=nxt), user)
    if is_import(order):
        notify_order(order, "importacion", f"📦 Importación {order.get('folio') or 'S/N'} avanzó a {nxt}", user["id"],
                     dept=IMPORT_DEPT, assigned=order.get("asignado_a"))
    else:
        notify_order(order, "avance", f"📌 {order.get('folio') or 'S/N'} avanzó a {nxt}: {order.get('cliente')}", user["id"],
                     dept=order.get("stage"), assigned=order.get("asignado_a"))
    return await save_step(order_id, {"paso": cur + 1}, f"✅ Listo: {steps[cur]} → {nxt}", user)


@router.post("/orders/{order_id}/pausar")
async def pause_order(order_id: str, payload: MotivoIn, user=Depends(current_user)):
    order = await load_workable(order_id, user)
    if order.get("pausa"):
        raise HTTPException(400, "El trabajo ya está pausado")
    etapa = enrich_order(dict(order)).get("paso_actual") or order.get("stage")
    pausa = {"etapa": etapa, "motivo": payload.motivo.strip(), "fecha": now_iso(), "usuario": user["name"]}
    notas = ((order.get("notas") or "").rstrip() + f"\n[PAUSADO en {etapa}]: {pausa['motivo']}").lstrip()
    notify_order(order, "pausa", f"⏸️ {order.get('folio') or 'S/N'} pausado en {etapa}: {pausa['motivo']}", user["id"])
    return await save_step(order_id, {"pausa": pausa, "notas": notas}, f"⏸️ Pausó en {etapa}: {pausa['motivo']}", user)


@router.post("/orders/{order_id}/reanudar")
async def resume_order(order_id: str, user=Depends(current_user)):
    order = await load_workable(order_id, user)
    p = order.get("pausa")
    if not p:
        raise HTTPException(400, "El trabajo no está pausado")
    notas = "\n".join(l for l in (order.get("notas") or "").split("\n") if not l.startswith("[PAUSADO en "))
    notify_order(order, "reanudado", f"▶️ {order.get('folio') or 'S/N'} reanudado en {p['etapa']}", user["id"])
    return await save_step(order_id, {"pausa": None, "notas": notas}, f"▶️ Reanudó el trabajo en {p['etapa']}", user)


@router.post("/orders/{order_id}/regresar")
async def return_order(order_id: str, payload: RegresarIn, user=Depends(current_user)):
    order = await load_workable(order_id, user)
    steps = route_steps(order)
    motivo = payload.motivo.strip()
    if steps:
        cur = current_step(order, steps)
        valid = [i for i in range(cur) if steps[i] != "Ventas"]
        dest = next((i for i in valid if steps[i] == payload.destino), None)
        if dest is None:
            raise HTTPException(400, "Elige una etapa anterior válida de la ruta")
        sets, desde = {"paso": dest, "stage": step_stage(steps[dest])}, steps[cur]
    else:
        check_stage(payload.destino)
        if payload.destino == order.get("stage"):
            raise HTTPException(400, "Elige una etapa distinta a la actual")
        sets, desde = {"stage": payload.destino}, order.get("stage")
    notas = ((order.get("notas") or "").rstrip() + f"\n[REPETIR]: {motivo} (Regresó a {payload.destino})").lstrip()
    sets.update({"progreso": 0, "pausa": None, "notas": notas})
    result = await save_step(order_id, sets, f"🔄 Regresó de {desde} a {payload.destino}: {motivo}", user)

    notify_order(order, "regreso", f"🔄 {order.get('folio') or 'S/N'} regresó a {payload.destino}: {motivo}", user["id"], dept=sets["stage"])
    return result


@router.delete("/orders/{order_id}")
async def delete_order(order_id: str, user=Depends(STAFF)):
    r = await db.orders.update_one(
        {"id": order_id}, 
        {"$set": {"is_archived": True, "archived_at": now_iso(), "archived_by": user["name"]}}
    )
    if r.modified_count == 0:
        raise HTTPException(404, "Pedido no encontrado")
    o = await get_order_or_404(order_id)
    notify_order(o, "cancelado", f"🗑️ {o.get('folio') or 'S/N'} cancelado: {o.get('cliente')}", user["id"])
    return {"ok": True, "message": "Pedido archivado en el historial."}


@router.post("/orders/{order_id}/abonos")
async def add_abono(order_id: str, payload: AbonoIn, user=Depends(STAFF)):
    return await op_add_abono(order_id, payload.monto, payload.nota, user)


@router.delete("/orders/{order_id}/abonos/{abono_id}")
async def delete_abono(order_id: str, abono_id: str, user=Depends(STAFF)):
    order = await get_order_or_404(order_id)
    if not any(a["id"] == abono_id for a in order.get("abonos") or []):
        raise HTTPException(404, "Abono no encontrado")
    await db.orders.update_one({"id": order_id}, {"$pull": {"abonos": {"id": abono_id}},
                                                  "$push": {"historial": log_entry(user, "Eliminó un abono")}})
    return enrich_order(await get_order_or_404(order_id))


@router.post("/orders/{order_id}/notas")
async def add_note(order_id: str, payload: NotaIn, user=Depends(current_user)):
    order = await get_order_or_404(order_id)
    if not can_work_on(user, order):
        raise HTTPException(403, "Este trabajo no está asignado a ti ni a tu departamento")
    
    await db.orders.update_one({"id": order_id}, {"$push": {"historial": log_entry(user, payload.texto)},
                                                  "$set": {"updated_at": now_iso()}})
    return hide_money(enrich_order(await get_order_or_404(order_id)), user)


@router.post("/orders/{order_id}/photos")
async def upload_order_photo(order_id: str, file: UploadFile = File(...), user=Depends(current_user)):
    if not can_work_on(user, await get_order_or_404(order_id)):
        raise HTTPException(403, "No puedes editar este pedido")
    ext = ALLOWED_IMAGE_TYPES.get(file.content_type)
    if not ext:
        raise HTTPException(400, "Solo se permiten imágenes JPG, PNG o WEBP")
    data = await file.read()
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(400, "La imagen supera 25 MB")
    try:
        data = await asyncio.to_thread(shrink_image, data, 2000, 82)
    except Exception:
        raise HTTPException(400, "No se pudo leer la imagen")
    ext, content_type = "jpg", "image/jpeg"
    path = f"{APP_NAME}/orders/{order_id}/{new_id()}.{ext}"
    try:
        result = await asyncio.to_thread(put_object, path, data, content_type)
    except Exception as e:
        logger.error(f"Upload failed: {e}")
        raise HTTPException(502, "No se pudo subir la imagen")
    
    foto = {
        "path": result["path"], 
        "url": result.get("url", ""), 
        "nombre": file.filename, 
        "subido_por": user["name"], 
        "created_at": now_iso()
    }
    
    await db.files.insert_one({
        "id": new_id(), 
        "user_id": user["id"], 
        "order_id": order_id,
        "storage_path": result["path"], 
        "url": result.get("url", ""),
        "original_filename": file.filename,
        "content_type": content_type, 
        "size": result.get("size", len(data)),
        "is_deleted": False, 
        "created_at": now_iso()
    })
    
    await db.orders.update_one({"id": order_id}, {"$push": {"fotos": foto}, "$set": {"updated_at": now_iso()}})
    return foto


@router.delete("/orders/{order_id}/photos")
async def delete_order_photo(order_id: str, path: str = Query(...), user=Depends(current_user)):
    order = await get_order_or_404(order_id)
    if not can_work_on(user, order):
        raise HTTPException(403, "No puedes editar este pedido")
    await db.orders.update_one({"id": order_id}, {"$pull": {"fotos": {"path": path}}})
    await db.files.update_one({"storage_path": path}, {"$set": {"is_deleted": True}})
    return {"ok": True}


@router.get("/files/{path:path}")
async def download_file(path: str, auth: str = Query(...)):
    user = await db.users.find_one({"id": decode_token(auth), "activo": {"$ne": False}}, {"_id": 0, "id": 1})
    if not user:
        raise HTTPException(401, "Token inválido")
    
    record = await db.files.find_one({"storage_path": path, "is_deleted": False}, {"_id": 0})
    
    if record and record.get("url"):
        return RedirectResponse(url=record["url"])

    try:
        data, ctype = await asyncio.to_thread(get_object, path)
    except Exception as e:
        logger.error(f"Download failed: {e}")
        raise HTTPException(502, "No se pudo obtener la imagen")
        
    return Response(content=data, media_type=record.get("content_type", ctype) if record else ctype,
                    headers={"Cache-Control": "private, max-age=3600"})


@router.get("/orders/{order_id}")
async def get_order(order_id: str, user=Depends(current_user)):
    return hide_money(enrich_order(await get_order_or_404(order_id)), user)
