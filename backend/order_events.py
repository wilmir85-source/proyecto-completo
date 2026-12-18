import asyncio
from core import db, logger, now_iso, new_id, STAFF_ROLES, stage_depts
from routes_notifications import send_push_notification

INBOX_LIMIT = 50
PRODUCTION = {"Ceras", "Inyección", "Vulcanizado", "Casting", "Fabricación", "Grabado Láser", "Reparaciones"}
TITLES = {"creado": "Nuevo pedido", "avance": "Avance de etapa", "pausa": "Trabajo pausado", "reanudado": "Trabajo reanudado",
          "regreso": "Pedido regresado", "entregado": "Entregado al cliente", "cancelado": "Pedido cancelado",
          "importacion": "Importación de máquinas", "atrasado": "Pedido atrasado"}


async def recipients(actor_id, dept=None, assigned=None, include_actor=False):
    query = [{"role": {"$in": list(STAFF_ROLES)}}]
    if dept:
        query.append({"departamento": {"$in": stage_depts(dept)}})
    if assigned:
        query.append({"id": assigned})
    users = await db.users.find({"$or": query, "activo": {"$ne": False}}, {"_id": 0, "id": 1}).to_list(300)
    return list({u["id"] for u in users if include_actor or u["id"] != actor_id})


async def trim_inbox(user_id):
    old = await db.inbox.find({"user_id": user_id}, {"_id": 0, "id": 1}).sort("created_at", -1).skip(INBOX_LIMIT).to_list(1000)
    if old:
        await db.inbox.delete_many({"id": {"$in": [o["id"] for o in old]}})


async def deliver_to(ids, tipo, titulo, mensaje, url, ref_id=None, push_url=None, push_body=None):
    if ids:
        await db.inbox.insert_many([{"id": new_id(), "user_id": uid, "tipo": tipo, "ref_id": ref_id, "titulo": titulo,
                                     "mensaje": mensaje, "url": url, "leida": False, "created_at": now_iso()} for uid in ids])
    for uid in ids:
        await send_push_notification(uid, titulo, push_body or mensaje, push_url or url)
        await trim_inbox(uid)


async def _deliver(order, tipo, mensaje, actor_id, dept, assigned, include_actor):
    try:
        ids = await recipients(actor_id, dept, assigned, include_actor)
        url = f"/pedidos?pedido={order['id']}"
        await deliver_to(ids, tipo, TITLES[tipo], mensaje, url, order["id"], "/produccion" if dept in PRODUCTION else url)
    except Exception as e:
        logger.error(f"Error notificando evento {tipo}: {e}")


_TASKS = set()


def run_bg(coro):
    task = asyncio.create_task(coro)
    _TASKS.add(task)
    task.add_done_callback(_TASKS.discard)


def notify_order(order: dict, tipo: str, mensaje: str, actor_id: str, dept: str = None, assigned: str = None,
                 include_actor: bool = False):
    task = asyncio.create_task(_deliver(order, tipo, mensaje, actor_id, dept, assigned, include_actor))
    _TASKS.add(task)
    task.add_done_callback(_TASKS.discard)
