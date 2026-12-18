import os
import secrets
from html import escape
from datetime import datetime, timezone, timedelta
from typing import Optional, Union, List # <-- Agregamos Union y List
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, EmailStr, Field
from core import (db, STAGES, ROLES, now_iso, new_id, hash_password, verify_password, create_token,
                  current_user, require_roles, public_user)
from emailer import send_email
from routes_orders import overdue_check_bg

router = APIRouter(prefix="/api")
MAX_ATTEMPTS = 5
LOCK_MINUTES = 15


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str
    departamento: Optional[str] = None
    telefono: Optional[str] = ""


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserUpdate(BaseModel):
    role: Optional[str] = None
    departamento: Optional[Union[str, List[str]]] = None # <-- Acepta texto O lista
    telefono: Optional[str] = None
    activo: Optional[bool] = None
    name: Optional[str] = None


def auth_response(user):
    return {"token": create_token(user["id"]), "user": public_user(user)}


@router.post("/auth/register")
async def register(payload: RegisterIn):
    email = payload.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Email ya registrado")
    if payload.departamento and payload.departamento not in STAGES:
        raise HTTPException(400, "Departamento inválido")
    is_first = await db.users.count_documents({}) == 0
    role = "admin" if is_first else "trabajador"
    user = {"id": new_id(), "email": email, "name": payload.name, "password": hash_password(payload.password),
            "role": role, "departamento": payload.departamento, "telefono": payload.telefono or "",
            "activo": True, "calendar_token": new_id(), "created_at": now_iso()}
    await db.users.insert_one(user)
    return auth_response(user)


@router.post("/auth/login")
async def login(payload: LoginIn):
    email = payload.email.lower()
    attempt = await db.login_attempts.find_one({"identifier": email})
    now = datetime.now(timezone.utc)
    if attempt and attempt.get("count", 0) >= MAX_ATTEMPTS:
        locked_until = datetime.fromisoformat(attempt["last"]) + timedelta(minutes=LOCK_MINUTES)
        if now < locked_until:
            raise HTTPException(429, "Demasiados intentos. Intenta en 15 minutos")
        await db.login_attempts.delete_one({"identifier": email})
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password"]):
        await db.login_attempts.update_one({"identifier": email},
                                           {"$inc": {"count": 1}, "$set": {"last": now.isoformat()}}, upsert=True)
        raise HTTPException(401, "Credenciales inválidas")
    if user.get("activo") is False:
        raise HTTPException(403, "Usuario desactivado. Habla con el administrador")
    await db.login_attempts.delete_one({"identifier": email})
    overdue_check_bg()
    return auth_response(user)


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    email: EmailStr
    code: str
    password: str = Field(min_length=6)


RESET_MINUTES = 15


@router.post("/auth/forgot-password")
async def forgot_password(payload: ForgotIn):
    email = payload.email.lower()
    generic = {"ok": True, "message": "Si el correo existe, te enviamos un código"}
    user = await db.users.find_one({"email": email})
    if not user or user.get("activo") is False:
        return generic
    now = datetime.now(timezone.utc)
    prev = await db.password_resets.find_one({"email": email})
    if prev and now < datetime.fromisoformat(prev["created_at"]) + timedelta(seconds=60):
        raise HTTPException(429, "Espera un minuto antes de pedir otro código")
    code = f"{secrets.randbelow(1000000):06d}"
    await db.password_resets.update_one(
        {"email": email},
        {"$set": {"code_hash": hash_password(code), "created_at": now.isoformat(), "attempts": 0,
                  "expires_at": (now + timedelta(minutes=RESET_MINUTES)).isoformat()}}, upsert=True)
    html = ('<table role="presentation" width="100%" style="background:#0b0b0c"><tr><td align="center" style="padding:32px">'
            '<table role="presentation" width="440" style="background:#151517;border:1px solid #2a2a2e;border-radius:14px">'
            '<tr><td style="padding:32px;font-family:Arial,sans-serif;color:#e4e4e7">'
            '<div style="font-size:22px;color:#c5a572;margin-bottom:16px">Mundo de Joyas</div>'
            f'<p style="font-size:15px">Hola {escape(user.get("name") or "")}, usa este código para crear una contraseña nueva:</p>'
            f'<div style="font-size:34px;letter-spacing:10px;font-weight:bold;color:#c5a572;margin:24px 0">{code}</div>'
            f'<p style="font-size:13px;color:#a1a1aa">Vence en {RESET_MINUTES} minutos. Escríbelo en la pantalla de la app. '
            'Si no lo pediste, ignora este correo.</p>'
            '<p style="font-size:11px;color:#71717a;margin-top:24px">Enviado por Mundo de Joyas. Nunca te pediremos tu contraseña por correo.</p>'
            '</td></tr></table></td></tr></table>')
    try:
        await send_email(to=[email], subject="Tu código para recuperar la contraseña - Mundo de Joyas", html=html)
    except HTTPException:
        await db.password_resets.delete_one({"email": email})
        raise
    return generic


@router.post("/auth/reset-password")
async def reset_password(payload: ResetIn):
    email = payload.email.lower()
    rec = await db.password_resets.find_one({"email": email})
    bad = HTTPException(400, "Código inválido o vencido")
    if not rec or datetime.now(timezone.utc) > datetime.fromisoformat(rec["expires_at"]):
        raise bad
    if rec.get("attempts", 0) >= 5:
        await db.password_resets.delete_one({"email": email})
        raise HTTPException(400, "Demasiados intentos. Pide un código nuevo")
    if not verify_password(payload.code.strip(), rec["code_hash"]):
        await db.password_resets.update_one({"email": email}, {"$inc": {"attempts": 1}})
        raise bad
    await db.users.update_one({"email": email}, {"$set": {"password": hash_password(payload.password),
                                                          "password_reset_at": now_iso()}})
    await db.password_resets.delete_one({"email": email})
    await db.login_attempts.delete_one({"identifier": email})
    return {"ok": True}


@router.post("/users/{user_id}/reset-password")
async def admin_reset_password(user_id: str, admin=Depends(require_roles("admin"))):
    """Admin genera contraseña temporal para un trabajador."""
    import random, string
    target = await db.users.find_one({"id": user_id})
    if not target:
        raise HTTPException(404, "Usuario no encontrado")
    chars = string.ascii_letters + string.digits
    temp_password = ''.join(random.choices(chars, k=8))
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"password": hash_password(temp_password), "password_temporal": True}}
    )
    return {"temp_password": temp_password}


@router.get("/auth/me")
async def me(user=Depends(current_user)):
    return public_user(user)


@router.get("/users")
async def list_users(user=Depends(current_user)):
    users = await db.users.find({}, {"_id": 0, "password": 0}).sort("name", 1).to_list(500)
    return [public_user(u) for u in users]


@router.patch("/users/{user_id}")
async def update_user(user_id: str, payload: UserUpdate, admin=Depends(require_roles("admin"))):
    update = {k: v for k, v in payload.model_dump().items() if v is not None}
    if "role" in update and update["role"] not in ROLES:
        raise HTTPException(400, "Rol inválido")
    
    # --- VALIDACIÓN QUIRÚRGICA (Acepta un solo depto o una lista de deptos) ---
    depto_val = update.get("departamento")
    if depto_val:
        if isinstance(depto_val, list):
            for d in depto_val:
                if d not in STAGES:
                    raise HTTPException(400, f"Departamento inválido: {d}")
        elif isinstance(depto_val, str):
            if depto_val not in STAGES:
                raise HTTPException(400, "Departamento inválido")
    # --------------------------------------------------------------------------

    if user_id == admin["id"] and (update.get("role", "admin") != "admin" or update.get("activo") is False):
        raise HTTPException(400, "No puedes quitarte el rol de admin")
    r = await db.users.update_one({"id": user_id}, {"$set": update})
    if r.matched_count == 0:
        raise HTTPException(404, "Usuario no encontrado")
    return public_user(await db.users.find_one({"id": user_id}, {"_id": 0}))


async def seed_admin():
    await db.users.create_index("email", unique=True)
    await db.login_attempts.create_index("identifier")
    email = os.environ["ADMIN_EMAIL"].lower()
    password = os.environ["ADMIN_PASSWORD"]
    existing = await db.users.find_one({"email": email})
    if not existing:
        await db.users.insert_one({"id": new_id(), "email": email, "name": "Admin", "password": hash_password(password),
                                   "role": "admin", "departamento": None, "telefono": "", "activo": True,
                                   "calendar_token": new_id(), "created_at": now_iso()})
        return
    update = {"role": "admin", "activo": True}
    seed_hash = existing.get("admin_seed_hash")
    env_changed = not seed_hash or not verify_password(password, seed_hash)
    if env_changed:
        update["admin_seed_hash"] = hash_password(password)
    if (env_changed or not existing.get("password_reset_at")) and not verify_password(password, existing["password"]):
        update["password"] = hash_password(password)
    await db.users.update_one({"email": email}, {"$set": update})
    async for u in db.users.find({"calendar_token": {"$exists": False}}):
        await db.users.update_one({"id": u["id"]}, {"$set": {"calendar_token": new_id()}})
    await db.users.update_many({"role": {"$exists": False}}, {"$set": {"role": "trabajador", "activo": True}})