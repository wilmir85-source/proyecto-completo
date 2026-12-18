# Mapeo de labels del frontend a códigos de WORK_ROUTES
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
    "Fabricación (molde existente)": "fabricacion",
    # Legacy
    "Solo archivo 3D (STL)": "diseno_3d_stl",
    "Molde de hule": "diseno_3d_molde_cera",
    "Ceras (producción)": "ceras",
    "Joya por fundición directa (pieza única)": "diseno_3d_personalizado",
    "Joya en serie (producción con molde)": "diseno_3d_personalizado",
}

IMPORT_STEPS = {"Comprada (USA)", "En Bodega USA", "En Vuelo a GT", "En Aduana (GT)"}
ROUTE_TAG_RX = re.compile(r"\[RUTA:[^\]]*\]\n?")


def step_stage(step: str) -> str:
    if step in IMPORT_STEPS:
        return "Importación de máquinas"
    return "Terminado" if step == "Lista en Taller" else step


def normalize_type_code(tipo: str) -> str:
    """Convierte label o código al código canónico de WORK_ROUTES."""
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
