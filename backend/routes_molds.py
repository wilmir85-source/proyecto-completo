from fastapi import APIRouter, HTTPException, Depends, UploadFile, File
from pydantic import BaseModel
from typing import Optional, List
import os, io, asyncio, base64, json
import cloudinary
import cloudinary.uploader
from google import genai
from google.genai import types
from openai import OpenAI
from groq import Groq
from PIL import Image
from core import db, current_user, now_iso, new_id, logger
from dotenv import load_dotenv

load_dotenv()
router = APIRouter(prefix="/api")

# --- CONFIGURACIÓN DE CLOUDINARY ---
cloudinary.config(
    cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
    api_key=os.getenv("CLOUDINARY_API_KEY"),
    api_secret=os.getenv("CLOUDINARY_API_SECRET"),
    secure=True
)

# --- MODELOS DE DATOS ---
class LibreriaIn(BaseModel):
    nombre: str

class MoldeIn(BaseModel):
    libreria_id: Optional[str] = None
    numero: Optional[str] = ""
    tipo: Optional[str] = ""
    carrera: Optional[str] = ""
    medida: Optional[str] = ""
    notas: Optional[str] = ""
    foto_url: Optional[str] = ""
    nombre: Optional[str] = None
    descripcion: Optional[str] = None
    categoria: Optional[str] = None
    subcategoria: Optional[str] = None
    metal: Optional[str] = None
    talla: Optional[str] = None
    peso: Optional[float] = None
    tipo_piedra: Optional[str] = None
    cantidad_piedras: Optional[int] = None
    tags: Optional[List[str]] = None
    estado: Optional[str] = None
    favorito: Optional[bool] = None
    mostrar_en_catalogo: Optional[bool] = None
    fotos: Optional[List[str]] = None

class MoldeUpdate(BaseModel):
    numero: Optional[str] = None
    tipo: Optional[str] = None
    carrera: Optional[str] = None
    medida: Optional[str] = None
    notas: Optional[str] = None
    foto_url: Optional[str] = None
    libreria_id: Optional[str] = None
    nombre: Optional[str] = None
    descripcion: Optional[str] = None
    categoria: Optional[str] = None
    subcategoria: Optional[str] = None
    metal: Optional[str] = None
    talla: Optional[str] = None
    peso: Optional[float] = None
    tipo_piedra: Optional[str] = None
    cantidad_piedras: Optional[int] = None
    tags: Optional[List[str]] = None
    estado: Optional[str] = None
    favorito: Optional[bool] = None
    mostrar_en_catalogo: Optional[bool] = None
    fotos: Optional[List[str]] = None

class TextoIn(BaseModel):
    texto: str
    nombre: Optional[str] = ""

class UsoIn(BaseModel):
    order_id: str

class MoldeExtraido(BaseModel):
    numero: str
    tipo: str
    carrera: str
    medida: str
    notas: str

class ListaMoldes(BaseModel):
    titulo_hoja: str
    moldes: List[MoldeExtraido]

# --- CLIENTES DE IA ---
GEMINI_KEY = os.getenv("GEMINI_API_KEY")
OPENAI_KEY = os.getenv("OPENAI_API_KEY")
GROQ_KEY = os.getenv("GROQ_API_KEY")

client_gemini = genai.Client(api_key=GEMINI_KEY) if GEMINI_KEY else None
client_openai = OpenAI(api_key=OPENAI_KEY) if OPENAI_KEY else None
client_groq = Groq(api_key=GROQ_KEY) if GROQ_KEY else None

PROMPT_OCR = (
    "Analiza esta imagen que contiene una lista escrita a mano de moldes de joyería. "
    "1. Extrae el título principal de la hoja. "
    "2. Extrae TODOS los moldes que veas. Para cada molde, identifica el número, "
    "el tipo de joya, la carrera o diseño, la medida y las notas. "
    "Si el texto está borroso, haz tu mejor esfuerzo por adivinar. No dejes la lista vacía."
)

async def extraer_con_gemini(imagen):
    if not client_gemini: raise Exception("Gemini no configurado")
    modelos = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"]
    for modelo in modelos:
        try:
            response = await asyncio.to_thread(
                client_gemini.models.generate_content,
                model=modelo,
                contents=[PROMPT_OCR, imagen],
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=ListaMoldes,
                ),
            )
            return response.parsed.model_dump()
        except Exception as e:
            logger.warning(f"Falló Gemini con {modelo}: {e}")
            continue
    raise Exception("Todos los modelos de Gemini fallaron")

async def extraer_con_openai(imagen):
    if not client_openai: raise Exception("OpenAI no configurado")
    buffered = io.BytesIO()
    imagen.save(buffered, format="JPEG")
    img_str = base64.b64encode(buffered.getvalue()).decode("utf-8")
    img_url = f"data:image/jpeg;base64,{img_str}"

    response = await asyncio.to_thread(
        client_openai.beta.chat.completions.parse,
        model="gpt-4o-mini",
        messages=[
            {"role": "user", "content": [
                {"type": "text", "text": PROMPT_OCR},
                {"type": "image_url", "image_url": {"url": img_url}},
            ]}
        ],
        response_format=ListaMoldes,
        temperature=0,
    )
    return response.choices[0].message.parsed.model_dump()

async def extraer_con_groq(imagen):
    if not client_groq: raise Exception("Groq no configurado")
    buffered = io.BytesIO()
    imagen.save(buffered, format="JPEG")
    img_str = base64.b64encode(buffered.getvalue()).decode("utf-8")
    img_url = f"data:image/jpeg;base64,{img_str}"

    modelos = ["qwen/qwen3.8-27b", "meta-llama/llama-4-scout-17b-16e-instruct"]
    for modelo in modelos:
        try:
            response = await asyncio.to_thread(
                client_groq.chat.completions.create,
                model=modelo,
                messages=[
                    {"role": "user", "content": [
                        {"type": "text", "text": PROMPT_OCR + " Devuelve SOLO un JSON válido."},
                        {"type": "image_url", "image_url": {"url": img_url}},
                    ]}
                ],
                response_format={"type": "json_object"},
                temperature=0,
            )
            data = json.loads(response.choices[0].message.content)
            return ListaMoldes(**data).model_dump()
        except Exception as e:
            logger.warning(f"Falló Groq con {modelo}: {e}")
            continue
    raise Exception("Todos los modelos de Groq fallaron")


async def procesar_ocr(imagen):
    proveedores = [
        ("Gemini", extraer_con_gemini),
        ("Groq", extraer_con_groq),
        ("OpenAI", extraer_con_openai),
    ]
    for nombre, funcion in proveedores:
        try:
            logger.info(f"Intentando OCR con {nombre}...")
            resultado = await funcion(imagen)
            # ESTE LOG NOS DIRÁ QUÉ LEYÓ LA IA EXACTAMENTE
            logger.info(f"Respuesta de {nombre}: {resultado}") 
            
            if resultado.get("moldes") and len(resultado["moldes"]) > 0:
                return resultado
            else:
                logger.warning(f"{nombre} devolvió una lista vacía.")
        except Exception as e:
            logger.warning(f"Falló {nombre}: {e}. Pasando al siguiente proveedor...")
            continue
    raise HTTPException(503, "No se pudieron detectar moldes. Intenta con una foto más clara o crea el molde manualmente.")

@router.post("/molds/scan")
async def scan_mold_image(file: UploadFile = File(...), user=Depends(current_user)):
    try:
        data = await file.read()
        with Image.open(io.BytesIO(data)) as imagen:
            if imagen.mode != "RGB":
                imagen = imagen.convert("RGB")
            
            datos = await procesar_ocr(imagen)
            return {"ok": True, "titulo": datos.get("titulo_hoja", ""), "moldes": datos.get("moldes", [])}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error OCR final: {e}")
        raise HTTPException(502, "Error al procesar la imagen.")

@router.post("/molds/upload-photo")
async def upload_mold_photo(file: UploadFile = File(...), user=Depends(current_user)):
    try:
        data = await file.read()
        result = await asyncio.to_thread(
            cloudinary.uploader.upload,
            io.BytesIO(data),
            folder="jarvis_moldes"
        )
        return {"ok": True, "url": result.get("secure_url")}
    except Exception as e:
        logger.error(f"Error subiendo foto a Cloudinary: {e}")
        raise HTTPException(500, "Error al subir la foto")

@router.get("/jarvis/live-token")
async def get_live_token():
    try:
        if not client_gemini:
            raise HTTPException(500, "Falta API KEY de Gemini.")
        token = client_gemini.auth_tokens.create(
            config={
                "uses": 1,
                "live_connect_constraints": {
                    "model": "gemini-2.0-flash-exp",
                    "config": {
                        "response_modalities": ["AUDIO"],
                        "speech_config": {
                            "voice_config": {"prebuilt_voice_config": {"voice_name": "Puck"}}
                        }
                    }
                }
            }
        )
        return {"token": token.name}
    except Exception as e:
        logger.error(f"Error creando token de voz: {e}")
        raise HTTPException(500, "Error al iniciar el sistema de voz")

@router.post("/libraries")
async def create_library(payload: LibreriaIn, user=Depends(current_user)):
    lib = {"id": new_id(), "nombre": payload.nombre, "creado_por": user["name"], "created_at": now_iso()}
    await db.libraries.insert_one(lib)
    lib.pop("_id", None)
    return lib

@router.get("/libraries")
async def get_libraries(user=Depends(current_user)):
    return await db.libraries.find({}, {"_id": 0}).sort("created_at", -1).to_list(100)

@router.delete("/libraries/{libreria_id}")
async def delete_library(libreria_id: str, user=Depends(current_user)):
    await db.libraries.delete_one({"id": libreria_id})
    await db.molds.update_many({"libreria_id": libreria_id}, {"$set": {"libreria_id": None}})
    return {"ok": True}

AUTO_PREFIX = "MJ-M-"

async def next_auto_number():
    nums = await db.molds.find({"numero": {"$regex": f"^{AUTO_PREFIX}\\d+$"}}, {"_id": 0, "numero": 1}).to_list(100000)
    top = max([int(m["numero"][len(AUTO_PREFIX):]) for m in nums], default=0)
    return f"{AUTO_PREFIX}{top + 1:03d}"

def check_catalog(data: dict, user, estado_actual=None):
    if "mostrar_en_catalogo" in data and user.get("role") not in ("admin", "ventas"):
        data.pop("mostrar_en_catalogo")
    estado = data.get("estado") or estado_actual or "Activo"
    if estado != "Activo":
        if data.get("mostrar_en_catalogo"):
            raise HTTPException(400, "Solo los moldes activos pueden mostrarse en el catálogo público")
        data["mostrar_en_catalogo"] = False

async def ensure_unique(numero: str, libreria_id, exclude_id: str = None):
    q = {"numero": numero, "libreria_id": libreria_id}
    if exclude_id:
        q["id"] = {"$ne": exclude_id}
    if await db.molds.find_one(q, {"_id": 1}):
        raise HTTPException(409, f"Ya existe un molde con el número {numero} en esta colección")

@router.get("/molds/next-number")
async def get_next_number(user=Depends(current_user)):
    return {"numero": await next_auto_number()}

@router.get("/molds")
async def get_all_molds(user=Depends(current_user)):
    return await db.molds.find({}, {"_id": 0}).sort("created_at", -1).to_list(10000)

@router.post("/molds")
async def save_mold(payload: MoldeIn, user=Depends(current_user)):
    molde = payload.model_dump()
    molde["numero"] = (molde.get("numero") or "").strip() or await next_auto_number()
    await ensure_unique(molde["numero"], molde.get("libreria_id"))
    molde["id"] = new_id()
    molde["creado_por"] = user["name"]
    molde["created_at"] = now_iso()
    molde["veces_usado"] = 0
    molde["estado"] = molde.get("estado") or "Activo"
    check_catalog(molde, user)
    molde["mostrar_en_catalogo"] = bool(molde.get("mostrar_en_catalogo"))
    await db.molds.insert_one(molde)
    molde.pop("_id", None)
    return molde

@router.get("/libraries/{libreria_id}/molds")
async def get_molds_by_library(libreria_id: str, user=Depends(current_user)):
    return await db.molds.find({"libreria_id": libreria_id}, {"_id": 0}).sort("numero", 1).to_list(1000)

@router.post("/molds/improve-description")
async def improve_description(payload: TextoIn, user=Depends(current_user)):
    if not payload.texto.strip():
        raise HTTPException(400, "Escribe primero una descripción")
    if not client_groq:
        raise HTTPException(503, "La IA de texto no está configurada")
    prompt = (
        "Eres redactor de un taller de joyería de lujo. Mejora esta descripción técnica de un molde de joyería"
        f" llamado '{payload.nombre or ''}'. Hazla clara, elegante y breve (máximo 3 frases), en español,"
        " sin inventar medidas ni materiales. Devuelve SOLO el texto mejorado.\n\n" + payload.texto
    )
    for modelo in ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"]:
        try:
            r = await asyncio.to_thread(client_groq.chat.completions.create, model=modelo,
                                        messages=[{"role": "user", "content": prompt}], temperature=0.4)
            return {"texto": r.choices[0].message.content.strip().strip('"')}
        except Exception as e:
            logger.warning(f"Falló Groq ({modelo}) al mejorar descripción: {e}")
    raise HTTPException(502, "La IA no respondió, intenta de nuevo")

@router.get("/molds/{molde_id}")
async def get_mold(molde_id: str, user=Depends(current_user)):
    m = await db.molds.find_one({"id": molde_id}, {"_id": 0})
    if not m:
        raise HTTPException(404, "Molde no encontrado")
    return m

@router.put("/molds/{molde_id}")
async def update_mold(molde_id: str, payload: MoldeUpdate, user=Depends(current_user)):
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if "libreria_id" in payload.model_fields_set and payload.libreria_id in (None, ""):
        updates["libreria_id"] = None
    if "numero" in updates:
        updates["numero"] = updates["numero"].strip()
        if not updates["numero"]:
            raise HTTPException(400, "El número es obligatorio")
        actual = await db.molds.find_one({"id": molde_id}, {"_id": 0, "libreria_id": 1}) or {}
        await ensure_unique(updates["numero"], updates.get("libreria_id", actual.get("libreria_id")), molde_id)
    if "estado" in updates or "mostrar_en_catalogo" in updates:
        actual = await db.molds.find_one({"id": molde_id}, {"_id": 0, "estado": 1}) or {}
        check_catalog(updates, user, actual.get("estado"))
    if updates:
        await db.molds.update_one({"id": molde_id}, {"$set": updates})
    return await db.molds.find_one({"id": molde_id}, {"_id": 0})

@router.post("/molds/{molde_id}/duplicate")
async def duplicate_mold(molde_id: str, user=Depends(current_user)):
    m = await db.molds.find_one({"id": molde_id}, {"_id": 0})
    if not m:
        raise HTTPException(404, "Molde no encontrado")
    m.update({"id": new_id(), "numero": await next_auto_number(), "creado_por": user["name"], "created_at": now_iso(),
              "veces_usado": 0, "ultimo_uso": None, "favorito": False, "mostrar_en_catalogo": False})
    if m.get("nombre"):
        m["nombre"] = f"{m['nombre']} (copia)"
    await db.molds.insert_one(m)
    m.pop("_id", None)
    return m

@router.post("/molds/{molde_id}/use")
async def use_mold(molde_id: str, payload: UsoIn, user=Depends(current_user)):
    if not await db.molds.find_one({"id": molde_id}, {"_id": 1}):
        raise HTTPException(404, "Molde no encontrado")
    order = await db.orders.find_one({"id": payload.order_id}, {"_id": 0, "id": 1, "molde_id": 1})
    if not order:
        raise HTTPException(404, "Pedido no encontrado")
    if order.get("molde_id") == molde_id:
        return {"ok": True, "counted": False}
    await db.orders.update_one({"id": payload.order_id}, {"$set": {"molde_id": molde_id}})
    await db.molds.update_one({"id": molde_id}, {"$inc": {"veces_usado": 1}, "$set": {"ultimo_uso": now_iso()}})
    return {"ok": True, "counted": True}

@router.delete("/molds/{molde_id}")
async def delete_mold(molde_id: str, user=Depends(current_user)):
    await db.molds.delete_one({"id": molde_id})
    return {"ok": True}
