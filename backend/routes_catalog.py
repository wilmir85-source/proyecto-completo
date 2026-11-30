import os
import re
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Request
from pydantic import BaseModel, Field
from core import db, logger, now_iso, new_id, require_roles, STAFF_ROLES
from order_events import deliver_to
from routes_settings import get_settings

router = APIRouter(prefix="/api")
PUBLIC_FIELDS = {"_id": 0, "id": 1, "nombre": 1, "tipo": 1, "carrera": 1, "categoria": 1, "subcategoria": 1,
                 "descripcion": 1, "foto_url": 1, "fotos": 1, "libreria_id": 1, "created_at": 1}
VISIBLE = {"mostrar_en_catalogo": True, "estado": {"$in": [None, "Activo"]}}
RATE_LIMIT = 3
ESTADOS = ("Nueva", "Atendida", "Descartada")


class SolicitudIn(BaseModel):
    molde_id: str
    nombre: str = Field(min_length=2, max_length=120)
    telefono: str = Field(min_length=6, max_length=30)
    email: Optional[str] = Field(default="", max_length=120)
    talla: Optional[str] = Field(default="", max_length=60)
    notas: Optional[str] = Field(default="", max_length=1000)
    website: Optional[str] = ""


class EstadoIn(BaseModel):
    estado: str


CATEGORIES = ["Anillo", "Corona", "Arete", "Cadena", "Pulsera", "Dije"]


def category_of(m):
    if m.get("categoria"):
        return m["categoria"]
    t = (m.get("tipo") or "").lower()
    return next((c for c in CATEGORIES if c.lower() in t), "Otro")


def public_mold(m):
    nombre = m.get("nombre") or " · ".join(x for x in [m.get("tipo"), m.get("carrera")] if x) or "Diseño"
    return {"id": m["id"], "nombre": nombre, "categoria": category_of(m),
            "subcategoria": m.get("subcategoria") or "", "descripcion": m.get("descripcion") or "",
            "fotos": [u for u in [m.get("foto_url"), *(m.get("fotos") or [])] if u], "coleccion_id": m.get("libreria_id")}


async def whatsapp_number():
    env = os.environ.get("WHATSAPP_NUMBER", "")
    if env:
        return re.sub(r"\D", "", env)
    s = await get_settings()
    tel = re.sub(r"\D", "", s.get("telefono") or "")
    code = re.sub(r"\D", "", s.get("codigo_pais") or "")
    return f"{code}{tel}" if tel and code and not tel.startswith(code) else tel


@router.get("/public/catalog")
async def public_catalog(coleccion: Optional[str] = None):
    q = dict(VISIBLE)
    if coleccion:
        q["libreria_id"] = coleccion
    molds = await db.molds.find(q, PUBLIC_FIELDS).sort("created_at", -1).to_list(5000)
    lib_ids = list({m["libreria_id"] for m in molds if m.get("libreria_id")})
    libs = await db.libraries.find({"id": {"$in": lib_ids}}, {"_id": 0, "id": 1, "nombre": 1}).to_list(500)
    col = next((x for x in libs if x["id"] == coleccion), None) if coleccion else None
    if coleccion and not col:
        lib = await db.libraries.find_one({"id": coleccion}, {"_id": 0, "id": 1, "nombre": 1})
        if not lib:
            raise HTTPException(404, "Colección no encontrada")
        col = lib
    s = await get_settings()
    return {"negocio": s.get("nombre"), "whatsapp": await whatsapp_number(), "coleccion": col,
            "colecciones": libs, "moldes": [public_mold(m) for m in molds]}


@router.post("/solicitudes-catalogo")
async def create_solicitud(payload: SolicitudIn, request: Request):
    if payload.website:
        return {"ok": True}
    ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "")).split(",")[0].strip()
    since = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    if await db.solicitudes_catalogo.count_documents({"ip": ip, "fecha": {"$gte": since}}) >= RATE_LIMIT:
        raise HTTPException(429, "Ya recibimos varias solicitudes tuyas. Intenta de nuevo en una hora o escríbenos por WhatsApp.")
    m = await db.molds.find_one({"id": payload.molde_id, **VISIBLE}, PUBLIC_FIELDS)
    if not m:
        raise HTTPException(404, "Este diseño ya no está disponible")
    pm = public_mold(m)
    doc = {"id": new_id(), "nombre": payload.nombre.strip(), "telefono": payload.telefono.strip(),
           "email": (payload.email or "").strip(), "talla": (payload.talla or "").strip(), "notas": (payload.notas or "").strip(),
           "molde_id": pm["id"], "molde_nombre": pm["nombre"], "categoria": pm["categoria"], "foto": (pm["fotos"] or [""])[0],
           "estado": "Nueva", "fecha": now_iso(), "ip": ip}
    await db.solicitudes_catalogo.insert_one(doc)
    try:
        users = await db.users.find({"role": {"$in": list(STAFF_ROLES)}, "activo": {"$ne": False}}, {"_id": 0, "id": 1}).to_list(300)
        await deliver_to([u["id"] for u in users], "solicitud", "Nueva solicitud de cotización",
                         f"📝 Nueva solicitud de cotización: {doc['nombre']} está interesado en {doc['molde_nombre']}",
                         f"/solicitudes?id={doc['id']}", doc["id"])
    except Exception as e:
        logger.error(f"Error notificando solicitud de catálogo: {e}")
    return {"ok": True}


@router.get("/solicitudes-catalogo")
async def list_solicitudes(user=Depends(require_roles(*STAFF_ROLES))):
    return await db.solicitudes_catalogo.find({}, {"_id": 0, "ip": 0}).sort("fecha", -1).to_list(2000)


@router.patch("/solicitudes-catalogo/{sid}")
async def update_solicitud(sid: str, payload: EstadoIn, user=Depends(require_roles(*STAFF_ROLES))):
    if payload.estado not in ESTADOS:
        raise HTTPException(400, "Estado inválido")
    r = await db.solicitudes_catalogo.update_one({"id": sid}, {"$set": {"estado": payload.estado, "atendida_por": user["name"], "actualizada": now_iso()}})
    if not r.matched_count:
        raise HTTPException(404, "Solicitud no encontrada")
    return {"ok": True}
