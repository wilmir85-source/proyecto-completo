from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime, timedelta, timezone
from pymongo import ReturnDocument
from core import db, new_id, now_iso, current_user, require_roles

router = APIRouter(prefix="/api")
STAFF = require_roles("admin", "ventas")

class ProformaItem(BaseModel):
    nombre: str
    descripcion: str = ""
    precio_q: float = 0
    tipo: str = "stock"
    tiempo_entrega: str = "Inmediato"

class ProformaCliente(BaseModel):
    nombre: str
    telefono: str = ""
    direccion: str = ""

class ProformaDescuento(BaseModel):
    tipo: str = "porcentaje"
    valor: float = 0
    monto: float = Field(default=0, ge=0)

class ProformaIn(BaseModel):
    cliente: ProformaCliente
    items: List[ProformaItem]
    descuento: Optional[ProformaDescuento] = None
    abono_pagado: float = Field(default=0, ge=0)
    vigencia_dias: int = Field(default=15, ge=1, le=365)

@router.get("/proformas")
async def list_proformas(user=Depends(STAFF)):
    proformas = await db.proformas.find({"is_archived": {"$ne": True}}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return proformas

@router.post("/proformas")
async def create_proforma(payload: ProformaIn, user=Depends(STAFF)):
    counter = await db.counters.find_one_and_update(
        {"_id": "proforma_folio"},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER
    )
    folio = f"PROF-{counter['seq']:04d}"
    
    subtotal = sum(item.precio_q for item in payload.items)
    descuento = payload.descuento.model_dump() if payload.descuento else {"tipo": "porcentaje", "valor": 0, "monto": 0}
    valor = max(descuento["valor"], 0)
    descuento["monto"] = round(subtotal * min(valor, 100) / 100 if descuento["tipo"] == "porcentaje" else min(valor, subtotal), 2)
    total = round(max(subtotal - descuento["monto"], 0), 2)
    anticipo = round(total * 0.5, 2)
    saldo = round(total - anticipo, 2)
    ahora = datetime.now(timezone.utc)
    
    proforma = {
        "id": new_id(),
        "folio": folio,
        "cliente": payload.cliente.model_dump(),
        "items": [item.model_dump() for item in payload.items],
        "subtotal": subtotal,
        "descuento": descuento,
        "abono_pagado": payload.abono_pagado,
        "vigencia_dias": payload.vigencia_dias,
        "fecha_vigencia": (ahora + timedelta(days=payload.vigencia_dias)).isoformat(),
        "total_general": total,
        "anticipo_50": anticipo,
        "saldo_pagar": saldo,
        "creado_por": user["name"],
        "created_at": now_iso(),
        "is_archived": False
    }
    await db.proformas.insert_one(proforma)
    proforma.pop("_id", None)
    return proforma

@router.get("/proformas/{proforma_id}")
async def get_proforma(proforma_id: str, user=Depends(STAFF)):
    p = await db.proformas.find_one({"id": proforma_id}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Proforma no encontrada")
    return p
