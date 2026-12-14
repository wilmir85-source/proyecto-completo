from fastapi import APIRouter, HTTPException, Depends, Request
from pydantic import BaseModel
from pywebpush import webpush, WebPushException
import json
import os
import asyncio
from datetime import datetime, timezone, timedelta
from cryptography.hazmat.primitives import serialization
from py_vapid import Vapid01, b64urlencode
from core import db, current_user, now_iso

router = APIRouter(prefix="/api")

VAPID_CLAIMS = {"sub": "mailto:admin@joyeria.com"}
_VAPID = {}


async def vapid_keys() -> dict:
    """Llaves de alertas: del entorno si existen; si no, generadas una vez y guardadas en la base."""
    if _VAPID:
        return _VAPID
    if os.getenv("VAPID_PRIVATE_KEY") and os.getenv("VAPID_PUBLIC_KEY"):
        _VAPID.update(private=os.environ["VAPID_PRIVATE_KEY"], public=os.environ["VAPID_PUBLIC_KEY"])
        return _VAPID
    doc = await db.settings.find_one({"id": "vapid"}, {"_id": 0})
    if not doc:
        v = Vapid01()
        v.generate_keys()
        raw = v.private_key.private_numbers().private_value.to_bytes(32, "big")
        pub = v.public_key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
        await db.settings.update_one({"id": "vapid"}, {"$setOnInsert": {"private": b64urlencode(raw), "public": b64urlencode(pub),
                                                                       "created_at": now_iso()}}, upsert=True)
        doc = await db.settings.find_one({"id": "vapid"}, {"_id": 0})
    _VAPID.update(private=doc["private"], public=doc["public"])
    return _VAPID


@router.get("/notifications/vapid-public-key")
async def vapid_public_key():
    return {"key": (await vapid_keys())["public"]}

class PushSubscription(BaseModel):
    endpoint: str
    expirationTime: int | float | str | None = None
    keys: dict

MAX_DEVICES = 10


@router.post("/notifications/subscribe")
async def subscribe(subscription: PushSubscription, request: Request, user=Depends(current_user)):
    vapid = (await vapid_keys())["public"]
    sub = subscription.model_dump()
    device = {"endpoint": sub["endpoint"], "keys": sub["keys"], "vapid": vapid,
              "equipo": (request.headers.get("user-agent") or "")[:160], "updated_at": now_iso()}
    await db.users.update_many({"push_devices.endpoint": sub["endpoint"]}, {"$pull": {"push_devices": {"endpoint": sub["endpoint"]}}})
    await db.users.update_many({"push_subscription.endpoint": sub["endpoint"]}, {"$unset": {"push_subscription": "", "push_vapid": ""}})
    fresh = await db.users.find_one({"id": user["id"]}, {"_id": 0, "push_subscription": 1, "push_vapid": 1})
    extra = []
    legacy = (fresh or {}).get("push_subscription")
    if legacy and fresh.get("push_vapid") == vapid:
        extra.append({"endpoint": legacy["endpoint"], "keys": legacy["keys"], "vapid": vapid, "equipo": "", "updated_at": now_iso()})
    await db.users.update_one({"id": user["id"]}, {
        "$push": {"push_devices": {"$each": extra + [device], "$slice": -MAX_DEVICES}},
        "$unset": {"push_subscription": "", "push_vapid": ""}, "$set": {"updated_at": now_iso()}})
    u = await db.users.find_one({"id": user["id"]}, {"_id": 0, "push_devices": 1})
    return {"ok": True, "message": "Suscripción guardada.", "equipos": len(u.get("push_devices") or [])}


def user_devices(user: dict, vapid: str) -> list:
    devs = [d for d in user.get("push_devices") or [] if d.get("vapid") == vapid]
    legacy = user.get("push_subscription")
    if legacy and user.get("push_vapid") == vapid and all(d["endpoint"] != legacy.get("endpoint") for d in devs):
        devs.append({"endpoint": legacy["endpoint"], "keys": legacy.get("keys") or {}, "legacy": True})
    return devs


async def _send_one(user_id, device, payload, keys) -> bool:
    try:
        await asyncio.to_thread(webpush, subscription_info={"endpoint": device["endpoint"], "keys": device["keys"]},
                                data=json.dumps(payload), vapid_private_key=keys["private"], vapid_claims=dict(VAPID_CLAIMS))
        return True
    except WebPushException as ex:
        print(f"Error enviando push: {ex}")
        if "410" in str(ex) or "404" in str(ex):
            if device.get("legacy"):
                await db.users.update_one({"id": user_id}, {"$unset": {"push_subscription": "", "push_vapid": ""}})
            else:
                await db.users.update_one({"id": user_id}, {"$pull": {"push_devices": {"endpoint": device["endpoint"]}}})
        return False
    except Exception as ex:
        print(f"Error enviando push: {ex}")
        return False


async def send_push_notification(user_id: str, title: str, body: str, url: str = "/"):
    user = await db.users.find_one({"id": user_id})
    if not user:
        return False
    keys = await vapid_keys()
    devices = user_devices(user, keys["public"])
    if not devices:
        return False
    payload = {
        "title": title, "body": body, "url": url,
        "icon": "/icon-192.png", "badge": "/icon-192.png",
        "apns": {"payload": {"aps": {"sound": "default"}}}
    }
    results = await asyncio.gather(*[_send_one(user_id, d, payload, keys) for d in devices])
    return any(results)

async def notify_all_users(title: str, body: str, url: str = "/"):
    users_with_push = await db.users.find({"$or": [{"push_subscription": {"$exists": True}}, {"push_devices.0": {"$exists": True}}]}).to_list(100)
    enviados = 0
    for u in users_with_push:
        if await send_push_notification(u["id"], title, body, url):
            enviados += 1
    return enviados

@router.post("/notifications/test")
async def test_notification(user=Depends(current_user)):
    success = await send_push_notification(
        user_id=user["id"],
        title="¡Hola, señor!",
        body="Soy Jarvis. Esta es una prueba de mi nueva voz. Todo está funcionando perfectamente.",
        url="/pedidos"
    )
    if success:
        return {"ok": True, "message": "Notificación enviada. Revisa tu pantalla."}
    raise HTTPException(400, "No se pudo enviar. Revisa si diste permiso o si la suscripción expiró.")

@router.get("/cron/morning")
async def morning_reminders():
    orders = await db.orders.find({"is_archived": {"$ne": True}}).to_list(1000)
    materials = await db.materials.find({}).to_list(500)
    hoy = datetime.now(timezone.utc)
    
    atrasados, inminentes, estancados = 0, 0, 0

    for o in orders:
        if o.get("stage") in ["Terminado", "Entregado"]: continue
        fecha_str = o.get("fecha_entrega")
        if fecha_str:
            try:
                fecha = datetime.fromisoformat(fecha_str.replace("Z", "+00:00"))
                if fecha < hoy: atrasados += 1
                elif (fecha - hoy).total_seconds() < 86400: inminentes += 1
            except Exception: pass
        
        updated_str = o.get("updated_at")
        if updated_str and o.get("stage") not in ["Ventas", "Terminado", "Entregado"]:
            try:
                updated = datetime.fromisoformat(updated_str.replace("Z", "+00:00"))
                if (hoy - updated).days >= 3: estancados += 1
            except Exception: pass

    stock_bajo = sum(1 for m in materials if float(m.get("cantidad", 0)) <= float(m.get("minimo", 0)))
    
    reporte = []
    if atrasados > 0: reporte.append(f"🔴 {atrasados} atrasados.")
    if inminentes > 0: reporte.append(f"⏰ {inminentes} vencen hoy/mañana.")
    if estancados > 0: reporte.append(f"⚠️ {estancados} estancados (+3 días).")
    if stock_bajo > 0: reporte.append(f"📦 {stock_bajo} materiales bajos.")

    if not reporte:
        title, body = "Todo en orden ☕", "Buenos días, señor. No hay retrasos ni problemas de inventario. Excelente trabajo."
    else:
        title, body = "¡A trabajar! 📋", " ".join(reporte) + " Revise el tablero."

    enviados = await notify_all_users(title, body, "/pedidos")
    return {"ok": True, "enviados": enviados, "reporte": body}

@router.get("/cron/evening")
async def evening_summary():
    orders = await db.orders.find({"is_archived": {"$ne": True}}).to_list(1000)
    hoy = datetime.now(timezone.utc)
    
    atrasados, inminentes = 0, 0

    for o in orders:
        if o.get("stage") in ["Terminado", "Entregado"]: continue
        fecha_str = o.get("fecha_entrega")
        if fecha_str:
            try:
                fecha = datetime.fromisoformat(fecha_str.replace("Z", "+00:00"))
                if fecha < hoy: atrasados += 1
                elif (fecha - hoy).total_seconds() < 86400: inminentes += 1
            except Exception: pass

    if atrasados == 0 and inminentes == 0:
        return {"ok": True, "message": "Sin urgencias nocturnas. No se envió notificación."}

    reporte = []
    if atrasados > 0: reporte.append(f"🔴 {atrasados} pedidos atrasados.")
    if inminentes > 0: reporte.append(f"⏰ {inminentes} vencen mañana.")
    
    body = " ".join(reporte) + " Revise el tablero antes de cerrar."
    enviados = await notify_all_users("🚨 URGENTE: Cierre de día", body, "/pedidos")
    return {"ok": True, "enviados": enviados, "reporte": body}