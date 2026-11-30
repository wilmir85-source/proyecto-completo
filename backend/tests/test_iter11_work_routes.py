# Iteration 11: tipo_trabajo routes (A-H), avanzar/pausar/reanudar/regresar, legacy orders, roles, PDF
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
CREATED = []


def login(email, pw):
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": email, "password": pw})
    if r.status_code != 200:
        pytest.skip(f"login failed {email}")
    d = r.json()
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {d['token']}", "Content-Type": "application/json"})
    s.user = d["user"]
    return s


@pytest.fixture(scope="module")
def admin():
    return login("admin@joyeria.com", "joyeria123")


@pytest.fixture(scope="module")
def maria():
    return login("maria@joyeria.com", "maria123")


@pytest.fixture(scope="module", autouse=True)
def cleanup(admin):
    yield
    for oid in CREATED:
        admin.delete(f"{BASE_URL}/api/orders/{oid}")
    # hard delete only our own ids
    try:
        from pymongo import MongoClient
        from dotenv import dotenv_values
        env = dotenv_values("/app/backend/.env")
        c = MongoClient(env["MONGO_URL"])
        c[env["DB_NAME"]].orders.delete_many({"id": {"$in": CREATED}})
    except Exception as e:
        print("cleanup mongo failed", e)


def create(admin, tipo, **kw):
    body = {"cliente": f"TEST_{tipo}", "descripcion": "TEST anillo", "tipo_trabajo": tipo, "notas": "nota inicial", **kw}
    r = admin.post(f"{BASE_URL}/api/orders", json=body)
    assert r.status_code == 200, r.text
    d = r.json()
    CREATED.append(d["id"])
    return d


def adv(s, oid, body=None):
    return s.post(f"{BASE_URL}/api/orders/{oid}/avanzar", json=body or {})


# --- Creation ---
class TestCreate:
    def test_fundicion(self, admin):
        d = create(admin, "fundicion", precio=1000, anticipo=300, metodo_pago_anticipo="Efectivo",
                   correo_cliente="test@example.com", cantidad_piedras=5, medida_talla="Talla 7", grabado="TEST")
        assert d["stage"] == "Ventas" and d["progreso"] == 0 and d["paso"] == 0
        assert d["ruta"] == ["Ventas", "Diseño 3D", "Casting", "Fabricación", "Terminado", "Entregado"]
        assert d["resina"] == "castable"
        assert d["notas"].startswith("[RUTA: Ventas > Diseño 3D > Casting > Fabricación > Terminado > Entregado]")
        assert len(d["abonos"]) == 1 and d["abonos"][0]["monto"] == 300 and "Efectivo" in d["abonos"][0]["nota"]
        assert d["abonado"] == 300 and d["saldo"] == 700
        g = admin.get(f"{BASE_URL}/api/orders").json()
        o = next(x for x in g if x["id"] == d["id"])
        assert o["cantidad_piedras"] == 5 and o["correo_cliente"] == "test@example.com"

    def test_molde(self, admin):
        d = create(admin, "molde", stage="Casting")
        assert d["stage"] == "Ventas"
        assert d["ruta"] == ["Ventas", "Diseño 3D", "Vulcanizado", "Terminado", "Entregado"]
        assert d["resina"] == "standard"

    def test_stl_no_resin(self, admin):
        d = create(admin, "stl")
        assert d.get("resina") is None

    def test_invalid(self, admin):
        r = admin.post(f"{BASE_URL}/api/orders", json={"cliente": "TEST_x", "descripcion": "x", "tipo_trabajo": "nope"})
        assert r.status_code == 400


# --- Route D flow + validations ---
class TestRouteD:
    def test_flow(self, admin, maria):
        d = create(admin, "fundicion")
        oid = d["id"]
        progs = [0]
        for _ in range(4):
            r = adv(admin, oid)
            assert r.status_code == 200, r.text
            progs.append(r.json()["progreso"])
        assert progs == [0, 20, 40, 60, 80]
        o = r.json()
        assert o["stage"] == "Terminado" and o["siguiente_paso"] == "Entregado"
        assert adv(admin, oid).status_code == 400  # terminated

    def test_patch_back_and_outside(self, admin):
        d = create(admin, "fundicion")
        oid = d["id"]
        adv(admin, oid); adv(admin, oid)  # Casting
        r = admin.patch(f"{BASE_URL}/api/orders/{oid}", json={"stage": "Diseño 3D"})
        assert r.status_code == 400
        r = admin.patch(f"{BASE_URL}/api/orders/{oid}", json={"stage": "Vulcanizado"})
        assert r.status_code == 400
        r = admin.patch(f"{BASE_URL}/api/orders/{oid}", json={"stage": "Terminado"})  # forward skip allowed
        assert r.status_code == 200 and r.json()["progreso"] == 80

    def test_worker_entregado_403(self, admin, maria):
        d = create(admin, "stl", asignado_a=maria.user["id"])
        oid = d["id"]
        r = maria.patch(f"{BASE_URL}/api/orders/{oid}", json={"stage": "Entregado"})
        assert r.status_code == 403, r.text
        # worker can advance
        r = adv(maria, oid)
        assert r.status_code == 200 and r.json()["stage"] == "Diseño 3D"
        assert r.json()["precio"] == 0  # money hidden

    def test_pause_resume(self, admin):
        d = create(admin, "fundicion")
        oid = d["id"]
        adv(admin, oid)
        r = admin.post(f"{BASE_URL}/api/orders/{oid}/pausar", json={})
        assert r.status_code == 422
        r = admin.post(f"{BASE_URL}/api/orders/{oid}/pausar", json={"motivo": "Falta material"})
        assert r.status_code == 200 and r.json()["pausa"]["motivo"] == "Falta material"
        assert r.json()["pausa"]["etapa"] == "Diseño 3D"
        assert adv(admin, oid).status_code == 400
        assert admin.post(f"{BASE_URL}/api/orders/{oid}/pausar", json={"motivo": "otra"}).status_code == 400
        r = admin.post(f"{BASE_URL}/api/orders/{oid}/reanudar")
        assert r.status_code == 200 and r.json()["pausa"] is None
        assert "[PAUSADO" not in r.json()["notas"]
        assert adv(admin, oid).status_code == 200

    def test_regresar(self, admin):
        d = create(admin, "serie")
        oid = d["id"]
        for _ in range(4):
            adv(admin, oid)  # Casting
        admin.post(f"{BASE_URL}/api/orders/{oid}/pausar", json={"motivo": "Falló fundición"})
        # invalid: later step / Ventas / same
        assert admin.post(f"{BASE_URL}/api/orders/{oid}/regresar", json={"motivo": "x1", "destino": "Fabricación"}).status_code == 400
        assert admin.post(f"{BASE_URL}/api/orders/{oid}/regresar", json={"motivo": "x1", "destino": "Ventas"}).status_code == 400
        assert admin.post(f"{BASE_URL}/api/orders/{oid}/regresar", json={"motivo": "x1", "destino": "Casting"}).status_code == 400
        r = admin.post(f"{BASE_URL}/api/orders/{oid}/regresar", json={"motivo": "Cera dañada", "destino": "Inyección"})
        assert r.status_code == 200, r.text
        o = r.json()
        assert o["stage"] == "Inyección" and o["pausa"] is None and o["paso"] == 3
        assert "[REPETIR]: Cera dañada" in o["notas"]
        assert any("Regresó de Casting a Inyección" in h["accion"] for h in o["historial"])


# --- Import route ---
class TestImport:
    def test_import_walk(self, admin):
        d = create(admin, "importacion")
        oid = d["id"]
        seen = []
        for _ in range(5):
            r = adv(admin, oid)
            assert r.status_code == 200, r.text
            o = r.json()
            seen.append((o["stage"], o["paso_actual"], o["progreso"]))
        assert seen[:4] == [("Importación de máquinas", "Comprada (USA)", 17), ("Importación de máquinas", "En Bodega USA", 33),
                            ("Importación de máquinas", "En Vuelo a GT", 50), ("Importación de máquinas", "En Aduana (GT)", 67)]
        assert seen[4][0] == "Terminado" and seen[4][1] == "Lista en Taller"
        r = admin.post(f"{BASE_URL}/api/orders/{oid}/regresar", json={"motivo": "aduana", "destino": "En Vuelo a GT"})
        assert r.status_code == 200 and r.json()["stage"] == "Importación de máquinas" and r.json()["paso_actual"] == "En Vuelo a GT"


# --- Legacy orders ---
class TestLegacy:
    def test_legacy(self, admin):
        r = admin.post(f"{BASE_URL}/api/orders", json={"cliente": "TEST_legacy", "descripcion": "x"})
        assert r.status_code == 200
        d = r.json(); CREATED.append(d["id"])
        oid = d["id"]
        assert d["ruta"] is None
        r = admin.patch(f"{BASE_URL}/api/orders/{oid}", json={"progreso": 35})
        assert r.status_code == 200 and r.json()["progreso"] == 35
        assert adv(admin, oid).status_code == 400
        r = adv(admin, oid, {"destino": "Casting"})
        assert r.status_code == 200 and r.json()["stage"] == "Casting"
        r = admin.post(f"{BASE_URL}/api/orders/{oid}/regresar", json={"motivo": "xx", "destino": "Reparaciones"})
        assert r.status_code == 200 and r.json()["stage"] == "Reparaciones"
        # assign tipo -> route activates
        r = admin.patch(f"{BASE_URL}/api/orders/{oid}", json={"tipo_trabajo": "reparacion"})
        assert r.status_code == 200
        o = r.json()
        assert o["ruta"][1] == "Reparaciones" and o["stage"] == "Reparaciones" and o["progreso"] == 33
        assert o["notas"].startswith("[RUTA: Ventas > Reparaciones")


# --- PDF ---
class TestPdf:
    def test_pdf(self, admin):
        d = create(admin, "fundicion", correo_cliente="test@example.com", cantidad_piedras=3, medida_talla="7", grabado="TEST",
                   precio=500, anticipo=100, metodo_pago_anticipo="Tarjeta")
        r = admin.get(f"{BASE_URL}/api/orders/{d['id']}/pdf")
        assert r.status_code == 200 and r.content[:4] == b"%PDF"
