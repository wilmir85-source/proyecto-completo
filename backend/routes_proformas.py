from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from typing import List, Optional
from pymongo import ReturnDocument
from core import db, new_id, now_iso, current_user, require_roles

router = APIRouter(prefix="/api")
STAFF = require_roles("admin", "ventas")

class ProformaItem(BaseModel):
    nombre: str
    descripcion: str = ""
    precio_q: float = 0
    tipo: str = "stock"  # "stock" o "importacion"
    tiempo_entrega: str = "Inmediato"

class ProformaCliente(BaseModel):
    nombre: str
    telefono: str = ""
    direccion: str = ""

class ProformaIn(BaseModel):
    cliente: ProformaCliente
    items: List[ProformaItem]

@router.get("/proformas")
async def list_proformas(user=Depends(STAFF)):
    proformas = await db.proformas.find({"is_archived": {"$ne": True}}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return proformas

@router.post("/proformas")
async def create_proforma(payload: ProformaIn, user=Depends(STAFF)):
    # Crear o incrementar el contador de folio
    counter = await db.counters.find_one_and_update(
        {"_id": "proforma_folio"},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER  # ✅ FIX: devuelve el doc actualizado
    )
    folio = f"PROF-{counter['seq']:04d}"
    
    # Calcular totales
    total = sum(item.precio_q for item in payload.items)
    anticipo = total * 0.5
    saldo = total - anticipo
    
    proforma = {
        "id": new_id(),
        "folio": folio,
        "cliente": payload.cliente.model_dump(),  # ✅ FIX: model_dump() en Pydantic v2
        "items": [item.model_dump() for item in payload.items],  # ✅ FIX
        "total_general": total,
        "anticipo_50": anticipo,
        "saldo_pagar": saldo,
        "creado_por": user["name"],
        "created_at": now_iso(),
        "is_archived": False
    }
    await db.proformas.insert_one(proforma)
    return proforma

@router.get("/proformas/{proforma_id}")
async def get_proforma(proforma_id: str, user=Depends(STAFF)):
    p = await db.proformas.find_one({"id": proforma_id}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Proforma no encontrada")
    return p
