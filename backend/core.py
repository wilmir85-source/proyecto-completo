from typing import Optional
from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import re
import uuid
import logging
import requests
import bcrypt
import jwt as pyjwt
import cloudinary
import cloudinary.uploader
import cloudinary.api
from datetime import datetime, timezone, timedelta
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from motor.motor_asyncio import AsyncIOMotorClient

logger = logging.getLogger("jarvis")

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]

EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "dummy_key_para_que_arranque")
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGO = "HS256"
JWT_EXP_HOURS = 24 * 7

# ============================================================
# 🗺️ MAPA DE RUTAS (flujo definido con el dueño)
# ============================================================

STAGES = [
    "Ventas", "Diseño 3D", "Impresión", "Impreso", "Vulcanizado",
    "Ceras e Inyección", "Casting", "Limado y Terminado",
    "Reparación", "Grabado Láser",
    "Terminado", "Entregado", "STL Terminado",
    "Comprada (USA)", "En Bodega USA", "En Vuelo a GT",
    "En Aduana (GT)", "Lista en Taller", "Entregada al Cliente"
]

ORDER_TYPES = [
    "Diseño 3D", "Ceras", "Reparación", "Importación de máquinas",
    "Vulcanizado", "Grabado láser", "Fabricación",
]

LEGACY_STAGES = {"3D": "Diseño 3D", "Láser": "Grabado Láser"}
ROLES = ["admin", "ventas", "trabajador"]
STAFF_ROLES = ("admin", "ventas")
DUE_SOON_HOURS = 48

cloudinary.config(
    cloud_name=os.environ.get("CLOUDINARY_CLOUD_NAME"),
    api_key=os.environ.get("CLOUDINARY_API_KEY"),
    api_secret=os.environ.get("CLOUDINARY_API_SECRET"),
    secure=True
)

APP_NAME = "jarvis-joyeria"
ALLOWED_IMAGE_TYPES = {
    "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png",
    "image/webp": "webp", "image/heic": "heic", "image/heif": "heif"
}
MAX_PHOTO_BYTES = 25 * 1024 * 1024


def shrink_image(data: bytes, max_px: int, quality: int) -> bytes:
    import io
    from PIL import Image, ImageOps
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(data)))
    if im.mode not in ("RGB", "L"):
        bg = Image.new("RGB", im.size, "white")
        bg.paste(im, mask=im.convert("RGBA").split()[-1])
        im = bg
    im.thumbnail((max_px, max_px))
    out = io.BytesIO()
    im.convert("RGB").save(out, "JPEG", quality=quality, optimize=True)
    return out.getvalue()


def init_storage(force: bool = False):
    return "cloudinary_ready"


def put_object(path: str, data: bytes, content_type: str) -> dict:
    try:
        public_id = path.rsplit('.', 1)[0] if '.' in path else path
        result = cloudinary.uploader.upload(
            data, public_id=public_id, resource_type="auto",
            use_filename=True, unique_filename=False
        )
        return {"url": result["secure_url"], "path": path}
    except Exception as e:
        print(f"Error subiendo a Cloudinary: {e}")
        raise HTTPException(500, "Error al guardar la foto")


def get_object(path: str):
    try:
        public_id = path.rsplit('.', 1)[0] if '.' in path else path
        res = cloudinary.api.resource(public_id)
        img_data = requests.get(res["secure_url"]).content
        return img_data, "image/jpeg"
    except Exception as e:
        logger.error(f"Error obteniendo foto de Cloudinary: {e}")
        raise HTTPException(404, "Foto no encontrada")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id() -> str:
    return str(uuid.uuid4())


def parse_dt(value):
    if not value:
        return None
    try:
        d = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def check_stage(stage):
    if stage is not None and stage not in STAGES:
        raise HTTPException(400, f"Etapa inválida. Opciones: {', '.join(STAGES)}")


def check_tipo(tipo):
    if tipo is not None and tipo not in ORDER_TYPES:
        raise HTTPException(400, f"Tipo inválido. Opciones: {', '.join(ORDER_TYPES)}")


# ============================================================
# 🗺️ RUTAS DE TRABAJO
# ============================================================
WORK_ROUTES = {
    "diseno_3d_stl": ("Archivo STL (envío digital)",
        ["Ventas", "Diseño 3D", "STL Terminado", "Entregado"]),
    "diseno_3d_solo_cera": ("Diseño 3D solo cera",
        ["Ventas", "Diseño 3D", "Impresión", "Impreso", "Vulcanizado", "Ceras e Inyección", "Terminado", "Entregado"]),
    "diseno_3d_molde_cera": ("Diseño 3D molde con cera",
        ["Ventas", "Diseño 3D", "Impresión", "Impreso", "Vulcanizado", "Ceras e Inyección", "Terminado", "Entregado"]),
    "diseno_3d_resina_casteable": ("Diseño 3D Resina casteable",
        ["Ventas", "Diseño 3D", "Impresión", "Impreso", "Terminado", "Entregado"]),
    "diseno_3d_resina_estandar": ("Diseño 3D Resina estándar",
        ["Ventas", "Diseño 3D", "Impresión", "Impreso", "Terminado", "Entregado"]),
    "diseno_3d_personalizado": ("Diseño 3D personalizado para producción",
        ["Ventas", "Diseño 3D", "Impresión", "Impreso", "Casting", "Limado y Terminado", "Terminado", "Entregado"]),
    "ceras": ("Ceras",
        ["Ventas", "Ceras e Inyección", "Terminado", "Entregado"]),
    "reparacion": ("Reparación",
        ["Ventas", "Reparación", "Terminado", "Entregado"]),
    "importacion": ("Importación de máquinas",
        ["Ventas", "Comprada (USA)", "En Bodega USA", "En Vuelo a GT", "En Aduana (GT)", "Lista en Taller", "Entregada al Cliente"]),
    "vulcanizado": ("Vulcanizado",
        ["Ventas", "Vulcanizado", "Ceras e Inyección", "Terminado", "Entregado"]),
    "grabado_laser": ("Grabado láser",
        ["Ventas", "Grabado Láser", "Terminado", "Entregado"]),
    "fabricacion": ("Fabricación (molde existente)",
        ["Ventas", "Ceras e Inyección", "Casting", "Limado y Terminado", "Terminado", "Entregado"]),
}

# Mapeo labels frontend → códigos WORK_ROUTES
LABEL_TO_CODE = {
    "Archivo STL (envío digital)": "diseno_3d_stl",
    "Diseño 3D solo cera": "diseno_3d_solo_cera",
    "Diseño 3D molde con cera": "diseno_3d_molde_cera",
    "Resina casteable": "diseno_3d_resina_casteable",
    "Resina estándar": "diseno_3d_resina_estandar",
    "Personalizado para producción": "diseno_3d_personalizado",
    "Ceras": "ceras",
    "Reparación": "reparacion",
    "Importación de máquinas": "importacion",
    "Vulcanizado": "vulcanizado",
    "Grabado láser": "grabado_laser",
    "Fabricación": "fabricacion",
    "Fabricación (molde existente)": "fabricacion",
    "Solo archivo 3D (STL)": "diseno_3d_stl",
    "Molde de hule": "diseno_3d_molde_cera",
    "Ceras (producción)": "ceras",
    "Joya por fundición directa (pieza única)": "diseno_3d_personalizado",
    "Joya en serie (producción con molde)": "diseno_3d_personalizado",
    "stl": "diseno_3d_stl",
    "molde": "diseno_3d_molde_cera",
    "fundicion": "diseno_3d_personalizado",
    "serie": "diseno_3d_personalizado",
    "grabado": "grabado_laser",
}

IMPORT_STEPS = {"Comprada (USA)", "En Bodega USA", "En Vuelo a GT", "En Aduana (GT)"}
ROUTE_TAG_RX = re.compile(r"\[RUTA:[^\]]*\]\n?")


def step_stage(step: str) -> str:
    if step in IMPORT_STEPS:
        return "Importación de máquinas"
    return "Terminado" if step == "Lista en Taller" else step


def normalize_type_code(tipo: str) -> str:
    if not tipo:
        return ""
    if tipo in WORK_ROUTES:
        return tipo
    return LABEL_TO_CODE.get(tipo, tipo)


def route_steps(o: dict):
    code = normalize_type_code(o.get("tipo_trabajo") or "")
    r = WORK_ROUTES.get(code)
    return r[1] if r else None


def current_step(o: dict, steps: list) -> int:
    p = o.get("paso")
    if isinstance(p, int) and 0 <= p < len(steps) and step_stage(steps[p]) == o.get("stage"):
        return p
    return next((i for i, s in enumerate(steps) if step_stage(s) == o.get("stage")), 0)


def resin_of(code) -> Optional[str]:
    code = normalize_type_code(code)
    if code == "diseno_3d_personalizado":
        return "castable"
    return "standard" if code in ("diseno_3d_molde_cera", "diseno_3d_solo_cera", "diseno_3d_resina_estandar") else None


def with_route_tag(notas: str, steps: list) -> str:
    return f"[RUTA: {' > '.join(steps)}]\n" + ROUTE_TAG_RX.sub("", notas or "").lstrip()


def check_work_type(code):
    code = normalize_type_code(code)
    if code is not None and code not in WORK_ROUTES:
        raise HTTPException(400, f"Tipo de trabajo inválido. Opciones: {', '.join(WORK_ROUTES)}")


_NAMES = "|".join(re.escape(n) for n in sorted(set(STAGES) | IMPORT_STEPS | {"Lista en Taller"}, key=len, reverse=True))
MOVE_RX = re.compile(rf"^(?:Movió de|🔄 Regresó de) ({_NAMES}) a ({_NAMES})(?::.*)?$")


def stage_times(o: dict) -> list:
    created = parse_dt(o.get("created_at"))
    if not created:
        return []
    moves = []
    for h in sorted(o.get("historial") or [], key=lambda x: x.get("fecha") or ""):
        m = MOVE_RX.match(h.get("accion") or "")
        t = parse_dt(h.get("fecha"))
        if m and t:
            moves.append((t, step_stage(m.group(1)), step_stage(m.group(2))))
    stage = moves[0][1] if moves else o.get("stage")
    start, totals, order_seen = created, {}, []
    for t, _, to in moves:
        if to == stage:
            continue
        totals[stage] = totals.get(stage, 0) + max((t - start).total_seconds(), 0)
        order_seen.append(stage)
        stage, start = to, t
    now = datetime.now(timezone.utc)
    if stage != "Entregado":
        totals[stage] = totals.get(stage, 0) + max((now - start).total_seconds(), 0)
    order_seen.append(stage)
    seen = list(dict.fromkeys(order_seen))
    return [{"etapa": s, "dias": round(totals.get(s, 0) / 86400, 1), "actual": s == o.get("stage") and s != "Entregado"} for s in seen if s in totals]


def due_status(order) -> str:
    if order.get("stage") in ["Terminado", "Entregado", "Entregada al Cliente"]:
        return "terminado"
    d = parse_dt(order.get("fecha_entrega"))
    if not d:
        return "sin_fecha"
    now = datetime.now(timezone.utc)
    if d < now:
        return "atrasado"
    if d - now <= timedelta(hours=DUE_SOON_HOURS):
        return "por_vencer"
    return "a_tiempo"


def enrich_order(o: dict) -> dict:
    total = float(o.get("precio") or 0)
    abonado = round(sum(float(a.get("monto") or 0) for a in o.get("abonos") or []), 2)
    saldo = round(max(total - abonado, 0), 2)
    o["abonado"] = abonado
    o["saldo"] = saldo
    o["estado_pago"] = "sin_precio" if total <= 0 else ("pagado" if saldo <= 0 else "debe")
    o["estado_entrega"] = due_status(o)
    o.setdefault("fotos", [])
    o.setdefault("abonos", [])
    o.setdefault("historial", [])
    o.setdefault("progreso", 0)
    o.setdefault("pausa", None)
    o["tiempo_etapas"] = stage_times(o)
    cur = next((t for t in o["tiempo_etapas"] if t["actual"]), None)
    o["dias_en_etapa"] = cur["dias"] if cur else None
    steps = route_steps(o)
    if steps:
        i = current_step(o, steps)
        code = normalize_type_code(o.get("tipo_trabajo") or "")
        o.update({
            "paso": i, "ruta": steps,
            "ruta_etapas": [step_stage(s) for s in steps],
            "paso_actual": steps[i],
            "siguiente_paso": steps[i + 1] if i + 1 < len(steps) else None,
            "progreso": round(i / (len(steps) - 1) * 100),
            "resina": resin_of(o.get("tipo_trabajo")),
            "tipo_trabajo_label": WORK_ROUTES[code][0] if code in WORK_ROUTES else None
        })
    else:
        o["ruta"] = None
    return o


def is_staff(user) -> bool:
    return user.get("role") in STAFF_ROLES


MONEY_RX = re.compile(r"Q\s?\d|abono|saldo", re.I)


def hide_money(order: dict, user) -> dict:
    if is_staff(user):
        return order
    order.update({"precio": 0, "abonos": [], "abonado": 0, "saldo": 0, "estado_pago": "sin_precio"})
    order["historial"] = [h for h in order.get("historial") or [] if not MONEY_RX.search(h.get("accion") or "")]
    return order


def can_work_on(user, order) -> bool:
    if is_staff(user):
        return True
    if order.get("asignado_a") == user["id"]:
        return True
    depto_usuario = user.get("departamento")
    if not depto_usuario:
        return False
    if isinstance(depto_usuario, list):
        return order.get("stage") in depto_usuario
    return order.get("stage") == depto_usuario


def public_user(u: dict) -> dict:
    return {k: u.get(k) for k in ("id", "email", "name", "role", "departamento", "telefono", "activo")}


# ---------- Auth ----------
security = HTTPBearer()


def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(p: str, h: str) -> bool:
    return bcrypt.checkpw(p.encode("utf-8"), h.encode("utf-8"))


def create_token(user_id: str) -> str:
    payload = {"sub": user_id, "type": "access",
               "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXP_HOURS)}
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


def decode_token(token: str) -> str:
    try:
        return pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])["sub"]
    except Exception:
        raise HTTPException(401, "Token inválido")


async def current_user(cred: HTTPAuthorizationCredentials = Depends(security)):
    user = await db.users.find_one({"id": decode_token(cred.credentials)}, {"_id": 0, "password": 0})
    if not user or user.get("activo") is False:
        raise HTTPException(401, "Usuario no encontrado o inactivo")
    return user


def require_roles(*roles):
    async def dep(user=Depends(current_user)):
        if user.get("role") not in roles:
            raise HTTPException(403, "No tienes permiso para esta acción")
        return user
    return dep
