import asyncio
import hmac
import os
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Request, HTTPException
from core import db, logger, now_iso, parse_dt, enrich_order, STAFF_ROLES
from order_events import deliver_to

router = APIRouter(prefix="/api")
_TASKS = set()
REMIND_EVERY = timedelta(hours=24)


def check_secret(request: Request):
    expected = os.environ.get("WEBHOOK_CRON_SECRET") or ""
    auth = request.headers.get("authorization") or ""
    token = auth[7:] if auth.lower().startswith("bearer ") else ""
    if not expected or not token or not hmac.compare_digest(token, expected):
        raise HTTPException(401, "No autorizado")


async def accept_run(request: Request, job: str) -> bool:
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(400, "Cuerpo inválido")
    run_id = request.headers.get("x-webhook-id") or (body or {}).get("run_id") or f"{job}-{now_iso()}"
    res = await db.cron_runs.update_one({"run_id": run_id}, {"$setOnInsert": {"run_id": run_id, "job": job, "at": now_iso()}}, upsert=True)
    return res.upserted_id is not None


def spawn(coro):
    t = asyncio.create_task(coro)
    _TASKS.add(t)
    t.add_done_callback(_TASKS.discard)


async def users_with_roles(roles):
    return [u["id"] for u in await db.users.find({"role": {"$in": roles}, "activo": {"$ne": False}}, {"_id": 0, "id": 1}).to_list(100)]


async def run_pause_reminders():
    try:
        now = datetime.now(timezone.utc)
        staff = await users_with_roles(list(STAFF_ROLES))
        async for o in db.orders.find({"pausa": {"$ne": None}, "is_archived": {"$ne": True}}, {"_id": 0}):
            p = o["pausa"]
            since, last = parse_dt(p.get("fecha")), parse_dt(p.get("ultimo_recordatorio"))
            if not since or now - since < REMIND_EVERY or (last and now - last < REMIND_EVERY):
                continue
            dias = max(int((now - since).total_seconds() // 86400), 1)
            msg = f"⏸️ Recordatorio: {o.get('folio') or 'S/N'} lleva {dias} {'día' if dias == 1 else 'días'} pausado en {p.get('etapa')}: {p.get('motivo')}"
            await deliver_to(staff, "recordatorio", "Pedido pausado", msg, f"/pedidos?pedido={o['id']}", o["id"])
            await db.orders.update_one({"id": o["id"]}, {"$set": {"pausa.ultimo_recordatorio": now.isoformat()}})
    except Exception as e:
        logger.error(f"Error en recordatorios de pausa: {e}")


def fmt_d(d):
    return f"{d:g} {'día' if d == 1 else 'días'}"


async def build_weekly_report():
    now = datetime.now(timezone.utc)
    week = now - timedelta(days=7)
    orders = [enrich_order(o) for o in await db.orders.find({}, {"_id": 0}).to_list(5000)]
    done = sum(1 for o in orders if any(
        (h.get("accion") or "").endswith((" a Terminado", " a Entregado")) and (parse_dt(h.get("fecha")) or week) > week
        for h in o.get("historial") or []))
    active = [o for o in orders if not o.get("is_archived") and o.get("stage") not in ("Terminado", "Entregado")]
    late = sum(1 for o in active if o.get("estado_entrega") == "atrasado")
    paused = [o for o in active if o.get("pausa")]
    recent = [o for o in orders if (parse_dt(o.get("updated_at")) or week) >= now - timedelta(days=30)]
    acc = {}
    for o in recent:
        for t in o.get("tiempo_etapas") or []:
            if t["etapa"] not in ("Ventas", "Terminado", "Entregado"):
                acc.setdefault(t["etapa"], []).append(t["dias"])
    avgs = sorted(((s, round(sum(v) / len(v), 1)) for s, v in acc.items()), key=lambda x: -x[1])
    lines = [f"✅ Completados esta semana: {done}", f"⏰ Atrasados ahora: {late}", f"⏸️ Pausados ahora: {len(paused)}"]
    if avgs:
        lines.append("⏱ Promedio por etapa: " + ", ".join(f"{s}: {fmt_d(d)}" for s, d in avgs))
        lines.append(f"🐢 Más lento: {avgs[0][0]} ({fmt_d(avgs[0][1])}) · 🐇 Más rápido: {avgs[-1][0]} ({fmt_d(avgs[-1][1])})")
    if paused:
        lines.append("Pausados: " + ", ".join(f"{o.get('folio')} en {o['pausa'].get('etapa')}" for o in paused[:8]))
    push = f"{done} completados · {late} atrasados · {len(paused)} pausados" + (f" · Más lento: {avgs[0][0]}" if avgs else "")
    return "\n".join(lines), push


async def run_weekly_report():
    try:
        msg, push = await build_weekly_report()
        await deliver_to(await users_with_roles(["admin"]), "reporte", "Resumen semanal del taller", msg, "/", push_body=push)
    except Exception as e:
        logger.error(f"Error en reporte semanal: {e}")


@router.post("/cron/pause-reminders")
async def cron_pause_reminders(request: Request):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    check_secret(request)
    if await accept_run(request, "pause-reminders"):
        spawn(run_pause_reminders())
    return {"accepted": True}


@router.post("/cron/weekly-report")
async def cron_weekly_report(request: Request):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    check_secret(request)
    if await accept_run(request, "weekly-report"):
        spawn(run_weekly_report())
    return {"accepted": True}
