import asyncio
import cloudinary
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, UploadFile, File, Query
from fastapi.responses import Response, RedirectResponse
from pydantic import BaseModel, Field
from pymongo import ReturnDocument
from datetime import datetime, timezone, timedelta
from core import (db, logger, APP_NAME, ALLOWED_IMAGE_TYPES, MAX_PHOTO_BYTES, put_object, get_object, now_iso, shrink_image,
                  new_id, check_stage, check_tipo, enrich_order, current_user, require_roles, is_staff, can_work_on, decode_token, hide_money)
from routes_notifications import send_push_notification

router = APIRouter(prefix="/api")
STAFF = require_roles("admin", "ventas")
WORKER_FIELDS = {"stage", "progreso", "notas"}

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
    es_castable: Optional[bool] = False
    sub_tipo_3d: Optional[str] = None
    requiere_anticipo: Optional[bool] = True  # ✅ NUEVO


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
    es_castable: Optional[bool] = None
    sub_tipo_3d: Optional[str] = None
    requiere_anticipo: Optional[bool] = None  # ✅ NUEVO


class AbonoIn(BaseModel):
    monto: float = Field(gt=0)
    nota: Optional[str] = ""


class NotaIn(BaseModel):
    texto: str = Field(min_length=1)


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
        "abonos": [], 
        "progreso": 0, 
        "creado_por": user["name"],
        "asignado_nombre": await assignee_name(data.get("asignado_a")),
        "historial": [log_entry(user, "Pedido creado")], 
        "created_at": now_iso(), 
        "updated_at": now_iso()
    }
    await db.orders.insert_one(order)
    order.pop("_id", None)
    
    async def notificar_creacion():
        try:
            admins = await db.users.find({"role": {"$in": ["admin", "ventas"]}, "push_subscription": {"$exists": True}}).to_list(10)
            for u in admins:
                await send_push_notification(u["id"], "🆕 Nuevo Pedido", f"Se registró el pedido {folio} para {order['cliente']}.", "/pedidos")
            
            dept = order.get("stage")
            if dept and dept not in ["Ventas", "Diseño 3D"]:
                dept_users = await db.users.find({"departamento": dept, "push_subscription": {"$exists": True}}).to_list(20)
                for u in dept_users:
                    await send_push_notification(u["id"], f"📌 Nuevo trabajo en {dept}", f"Pedido {folio}: {order['cliente']}", "/produccion")
        except Exception as e:
            logger.error(f"Error notificando nuevo pedido: {e}")

    asyncio.create_task(notificar_creacion())
    
    return enrich_order(order)


async def op_update_order(order_id: str, update: dict, user) -> dict:
    order = await get_order_or_404(order_id)
    if not can_work_on(user, order):
        raise HTTPException(403, "Este trabajo no está asignado a ti ni a tu departamento")
    if not is_staff(user) and set(update) - WORKER_FIELDS:
        raise HTTPException(403, "Solo puedes actualizar etapa, progreso y notas")
    check_stage(update.get("stage"))
    check_tipo(update.get("tipo"))
    
    if update.get("tipo") == "Diseño con molde" and update.get("sub_tipo_3d"):
        if update["sub_tipo_3d"] not in SUBTIPOS_DISENO_VALIDOS:
            raise HTTPException(400, f"sub_tipo_3d inválido. Opciones: {', '.join(SUBTIPOS_DISENO_VALIDOS)}")
    
    logs = []
    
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
    
    async def notificar_actualizacion():
        try:
            nuevo_stage = update.get("stage")
            viejo_stage = order.get("stage")

            if nuevo_stage and nuevo_stage != viejo_stage:
                if nuevo_stage not in ["Ventas", "Diseño 3D", "Terminado", "Entregado"]:
                    dept_users = await db.users.find({"departamento": nuevo_stage, "push_subscription": {"$exists": True}}).to_list(20)
                    for u in dept_users:
                        await send_push_notification(u["id"], f"📌 Pedido en {nuevo_stage}", f"El pedido {order.get('folio')} de {order['cliente']} te espera.", "/produccion")
                
                elif nuevo_stage in ["Terminado", "Entregado"]:
                    admins = await db.users.find({"role": {"$in": ["admin", "ventas"]}, "push_subscription": {"$exists": True}}).to_list(10)
                    for u in admins:
                        await send_push_notification(u["id"], f"✅ Pedido {nuevo_stage}", f"El pedido {order.get('folio')} de {order['cliente']} finalizó.", "/pedidos")
                    
                    if order.get("asignado_a"):
                        await send_push_notification(order["asignado_a"], "🎉 Trabajo Finalizado", f"El pedido {order.get('folio')} terminó.", "/mis-trabajos")
        except Exception as e:
            logger.error(f"Error notificando actualización: {e}")

    asyncio.create_task(notificar_actualizacion())
    
    return enrich_order(await get_order_or_404(order_id))


async def op_add_abono(order_id: str, monto: float, nota: str, user) -> dict:
    await get_order_or_404(order_id)
    abono = {"id": new_id(), "monto": round(monto, 2), "nota": nota or "", "fecha": now_iso(), "registrado_por": user["name"]}
    await db.orders.update_one({"id": order_id}, {"$push": {"abonos": abono, "historial": log_entry(user, f"Abono Q{monto:,.2f}")},
                                                  "$set": {"updated_at": now_iso()}})
    return enrich_order(await get_order_or_404(order_id))


@router.get("/orders")
async def list_orders(mine: bool = False, user=Depends(current_user)):
    query = {"is_archived": {"$ne": True}}
    orders = await db.orders.find(query, {"_id": 0}).sort("created_at", -1).to_list(2000)
    if mine:
        orders = [o for o in orders if o.get("asignado_a") == user["id"] or
                  (user.get("departamento") and o.get("stage") == user.get("departamento"))]
    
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


# ✅ NUEVO: Endpoint para reabrir pedidos entregados (solo Admin/Ventas)
@router.post("/orders/{order_id}/reabrir")
async def reabrir_order(order_id: str, user=Depends(STAFF)):
    order = await get_order_or_404(order_id)
    if order.get("stage") != "Entregado":
        raise HTTPException(400, "Solo se pueden reabrir pedidos entregados")
    
    await db.orders.update_one(
        {"id": order_id},
        {
            "$set": {
                "stage": "Ventas",
                "progreso": 0,
                "updated_at": now_iso()
            },
            "$push": {
                "historial": log_entry(user, f"🔄 Pedido reabierto por {user['name']} - Volvió a Ventas")
            }
        }
    )
    
    return {"ok": True, "message": "Pedido reabierto y enviado a Ventas"}


@router.delete("/orders/{order_id}")
async def delete_order(order_id: str, user=Depends(STAFF)):
    r = await db.orders.update_one(
        {"id": order_id}, 
        {"$set": {"is_archived": True, "archived_at": now_iso(), "archived_by": user["name"]}}
    )
    if r.modified_count == 0:
        raise HTTPException(404, "Pedido no encontrado")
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
