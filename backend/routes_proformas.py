from datetime import datetime, timedelta, timezone
from typing import List, Literal, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from pymongo import ReturnDocument
from core import db, new_id, require_roles, STAFF_ROLES

router = APIRouter(prefix="/api/proformas")
staff = Depends(require_roles(*STAFF_ROLES))


class Cliente(BaseModel):
    nombre: str = Field(min_length=1, max_length=150)
    telefono: Optional[str] = ""
    direccion: Optional[str] = ""


class Item(BaseModel):
    nombre: str = Field(min_length=1, max_length=200)
    descripcion: Optional[str] = ""
    precio_q: float = Field(ge=0)
    tipo: Literal["stock", "importacion"] = "stock"
    tiempo_entrega: Optional[str] = ""


class ProformaIn(BaseModel):
    cliente: Cliente
    items: List[Item] = Field(min_length=1)
    vigencia_dias: int = Field(default=15, ge=1, le=365)


def year():
    return datetime.now(timezone.utc).year


def fmt(y, n):
    return f"PROF-{y}-{n:03d}"


@router.get("/siguiente")
async def next_number(user=staff):
    c = await db.counters.find_one({"_id": f"proforma_{year()}"}) or {}
    return {"numero_proforma": fmt(year(), c.get("seq", 0) + 1)}


@router.post("")
async def create_proforma(payload: ProformaIn, user=staff):
    y = year()
    c = await db.counters.find_one_and_update({"_id": f"proforma_{y}"}, {"$inc": {"seq": 1}},
                                             upsert=True, return_document=ReturnDocument.AFTER)
    items = [{**i.model_dump(), "tiempo_entrega": (i.tiempo_entrega or "").strip() if i.tipo == "importacion" else ""} for i in payload.items]
    total = round(sum(i["precio_q"] for i in items), 2)
    anticipo = round(total / 2, 2)
    ahora = datetime.now(timezone.utc)
    doc = {"id": new_id(), "numero_proforma": fmt(y, c["seq"]), "fecha_creacion": ahora.isoformat(),
           "vigencia_dias": payload.vigencia_dias, "fecha_vigencia": (ahora + timedelta(days=payload.vigencia_dias)).isoformat(),
           "cliente": payload.cliente.model_dump(), "items": items, "total_general": total, "anticipo_50": anticipo,
           "saldo_pagar": round(total - anticipo, 2), "creado_por": user["name"]}
    await db.proformas.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.get("")
async def list_proformas(user=staff):
    return await db.proformas.find({}, {"_id": 0}).sort("fecha_creacion", -1).to_list(500)


@router.get("/{proforma_id}")
async def get_proforma(proforma_id: str, user=staff):
    p = await db.proformas.find_one({"id": proforma_id}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Proforma no encontrada")
    return p
