import asyncio
import hmac
import os
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Request, HTTPException, Depends
from core import db, logger, now_iso, parse_dt, enrich_order, STAFF_ROLES, stage_depts, new_id, require_roles
from order_events import deliver_to
from routes_orders import overdue_orders, step_label, my_depts, check_late_imports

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


async def users_with_roles_full(roles):
    return await db.users.find({"role": {"$in": roles}, "activo": {"$ne": False}}, {"_id": 0, "id": 1, "name": 1}).to_list(100)


async def log_reminder_sent(type_: str, details: list, total_orders: int = 0, triggered_by: str = "auto"):
    """Guarda en reminder_logs un registro de qué recordatorio se envió, a quiénes y qué pedidos incluía."""
    try:
        await db.reminder_logs.insert_one({
            "id": new_id(),
            "type": type_,
            "sent_at": now_iso(),
            "triggered_by": triggered_by,
            "total_orders": total_orders,
            "recipients_count": len(details),
            "recipients": [d.get("name", "?") for d in details],
            "details": details,
        })
    except Exception as e:
        logger.error(f"Error logging reminder: {e}")


async def run_pause_reminders():
    try:
        now = datetime.now(timezone.utc)
        staff = await users_with_roles(list(STAFF_ROLES))
        paused_log = []
        async for o in db.orders.find({"pausa": {"$ne": None}, "is_archived": {"$ne": True}}, {"_id": 0}):
            p = o["pausa"]
            since, last = parse_dt(p.get("fecha")), parse_dt(p.get("ultimo_recordatorio"))
            if not since or now - since < REMIND_EVERY or (last and now - last < REMIND_EVERY):
                continue
            dias = max(int((now - since).total_seconds() // 86400), 1)
            msg = f"⏸️ Recordatorio: {o.get('folio') or 'S/N'} lleva {dias} {'día' if dias == 1 else 'días'} pausado en {p.get('etapa')}: {p.get('motivo')}"
            await deliver_to(staff, "recordatorio", "Pedido pausado", msg, f"/pedidos?pedido={o['id']}", o["id"])
            await db.orders.update_one({"id": o["id"]}, {"$set": {"pausa.ultimo_recordatorio": now.isoformat()}})
            paused_log.append({"folio": o.get("folio", "S/N"), "cliente": o.get("cliente", ""), "stage": o.get("stage", "")})
        if paused_log:
            await log_reminder_sent("pause_reminders",
                [{"name": "Todo el taller", "order_count": len(paused_log), "orders": paused_log}],
                len(paused_log))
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


def overdue_line(o, now):
    dias = max((now - parse_dt(o["fecha_entrega"])).days, 1)
    return f"• {o.get('folio') or 'S/N'} · {o.get('cliente')} · {fmt_d(dias)} en {step_label(o)} · {o.get('asignado_nombre') or 'Sin asignar'}"


async def run_overdue_summary(triggered_by: str = "auto"):
    try:
        await check_late_imports()
    except Exception as e:
        logger.error(f"Error revisando importaciones retrasadas: {e}")
    try:
        now = datetime.now(timezone.utc)
        orders = sorted(await overdue_orders(), key=lambda o: o.get("fecha_entrega") or "")
        if not orders:
            return
        workers = await db.users.find({"role": {"$nin": list(STAFF_ROLES)}, "activo": {"$ne": False}}, {"_id": 0}).to_list(500)
        log_details = []
        for u in workers:
            depts = my_depts(u)
            mine = [o for o in orders if o.get("asignado_a") == u["id"] or (depts & set(stage_depts(o.get("stage"))))]
            if mine:
                n = len(mine)
                await deliver_to([u["id"]], "reporte", "Resumen de atrasos de hoy",
                                 f"⚠️ {n} {'pedido atrasado' if n == 1 else 'pedidos atrasados'} a tu cargo:\n" + "\n".join(overdue_line(o, now) for o in mine),
                                 "/mis-trabajos", push_body=f"{n} atrasados a tu cargo: " + ", ".join(o.get("folio") or "S/N" for o in mine[:6]))
                log_details.append({
                    "name": u.get("name", "?"),
                    "user_id": u["id"],
                    "order_count": n,
                    "orders": [{"folio": o.get("folio", "S/N"), "cliente": o.get("cliente", ""), "stage": o.get("stage", "")} for o in mine[:8]],
                })
        by_dept = {}
        for o in orders:
            by_dept.setdefault(o.get("stage"), []).append(o)
        lines = [f"⚠️ {len(orders)} pedidos atrasados en el taller"]
        for dept, os_ in sorted(by_dept.items(), key=lambda x: -len(x[1])):
            lines.append(f"\n{dept} ({len(os_)}):")
            lines += [overdue_line(o, now) for o in os_]
        push = " · ".join(f"{d}: {len(v)}" for d, v in by_dept.items())
        await deliver_to(await users_with_roles(list(STAFF_ROLES)), "reporte", "Resumen de atrasos por departamento", "\n".join(lines), "/pedidos",
                         push_body=f"{len(orders)} atrasados · {push}")
        if orders:
            await log_reminder_sent("overdue_summary", log_details, len(orders), triggered_by)
    except Exception as e:
        logger.error(f"Error en resumen de atrasos: {e}")


@router.post("/cron/overdue-summary")
async def cron_overdue_summary(request: Request):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    check_secret(request)
    if await accept_run(request, "overdue-summary"):
        spawn(run_overdue_summary())
    return {"accepted": True}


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


# ── Admin / Ventas: historial de recordatorios ───────────────────────────────

@router.get("/reminders")
async def list_reminder_logs(user=Depends(require_roles("admin", "ventas"))):
    """Devuelve los últimos 100 registros de recordatorios enviados."""
    logs = await db.reminder_logs.find({}, {"_id": 0}).sort("sent_at", -1).to_list(100)
    return logs


@router.post("/reminders/send")
async def send_manual_reminder(user=Depends(require_roles("admin", "ventas"))):
    """Dispara manualmente el resumen de atrasos y lo registra en el log."""
    spawn(run_overdue_summary(triggered_by=user.get("name", "Manual")))
    return {"ok": True, "message": "Recordatorio enviado"}
