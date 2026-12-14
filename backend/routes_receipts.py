from typing import Literal, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from pymongo import ReturnDocument
from core import db, new_id, now_iso, require_roles, STAFF_ROLES, enrich_order

router = APIRouter(prefix="/api/receipts")
staff = Depends(require_roles(*STAFF_ROLES))
MAX_SIGNATURE = 400_000


class ReceiptIn(BaseModel):
    order_id: str
    tipo: Literal["entrega", "cancelacion"]
    firma: Optional[str] = ""
    firmante: Optional[str] = Field(default="", max_length=120)


def event_date(o, tipo):
    if tipo == "cancelacion":
        return o.get("archived_at") or now_iso()
    hits = [h["fecha"] for h in o.get("historial") or [] if "Entregado" in (h.get("accion") or "")]
    return hits[-1] if hits else o.get("updated_at") or now_iso()


@router.post("")
async def create_receipt(payload: ReceiptIn, user=staff):
    o = await db.orders.find_one({"id": payload.order_id}, {"_id": 0})
    if not o:
        raise HTTPException(404, "Pedido no encontrado")
    if payload.tipo == "entrega" and o.get("stage") != "Entregado":
        raise HTTPException(400, "Solo se emite recibo de entrega para pedidos entregados")
    if payload.tipo == "cancelacion" and not o.get("is_archived"):
        raise HTTPException(400, "Solo se emite recibo de cancelación para pedidos cancelados")
    firma = payload.firma or ""
    if firma and (not firma.startswith("data:image/png;base64,") or len(firma) > MAX_SIGNATURE):
        raise HTTPException(400, "Firma inválida")
    c = await db.counters.find_one_and_update({"_id": "recibos"}, {"$inc": {"seq": 1}}, upsert=True,
                                             return_document=ReturnDocument.AFTER)
    e = enrich_order(dict(o))
    doc = {"id": new_id(), "folio": f"REC-{c['seq']:04d}", "tipo": payload.tipo, "order_id": o["id"],
           "folio_pedido": o.get("folio") or "S/N", "cliente": o.get("cliente"), "telefono": o.get("telefono_cliente") or "",
           "descripcion": o.get("descripcion") or "", "total": float(e.get("precio") or 0), "abonado": float(e.get("abonado") or 0),
           "saldo": float(e.get("saldo") or 0), "fecha_evento": event_date(o, payload.tipo), "fecha_emision": now_iso(),
           "emitido_por": user["name"], "firmante": (payload.firmante or "").strip(), "firma": firma}
    await db.receipts.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.get("")
async def list_receipts(order_id: Optional[str] = None, user=staff):
    q = {"order_id": order_id} if order_id else {}
    return await db.receipts.find(q, {"_id": 0, "firma": 0}).sort("fecha_emision", -1).to_list(2000)


@router.get("/{receipt_id}")
async def get_receipt(receipt_id: str, user=staff):
    r = await db.receipts.find_one({"id": receipt_id}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Recibo no encontrado")
    return r
