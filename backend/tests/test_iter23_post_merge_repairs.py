# Iteration 23: post-merge repairs - ORDER_TYPES, reopen endpoint, PDF, legacy import, worker finish
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")


def login(email, pw):
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": email, "password": pw})
    assert r.status_code == 200, r.text
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {r.json()['token']}"})
    s.user = r.json()["user"]
    return s


@pytest.fixture(scope="module")
def admin():
    return login("admin@joyeria.com", "joyeria123")


@pytest.fixture(scope="module")
def ventas():
    return login("ventas@joyeria.com", "ventas123")


@pytest.fixture(scope="module")
def maria():
    return login("maria@joyeria.com", "maria123")


@pytest.fixture(scope="module")
def created(admin):
    ids = []
    yield ids
    for i in ids:
        admin.delete(f"{BASE_URL}/api/orders/{i}")


def mk(sess, created, **kw):
    body = {"cliente": "TEST_Iter23", "descripcion": "Prueba"}
    body.update(kw)
    r = sess.post(f"{BASE_URL}/api/orders", json=body)
    assert r.status_code == 200, r.text
    created.append(r.json()["id"])
    return r.json()


def get(sess, oid):
    return next(x for x in sess.get(f"{BASE_URL}/api/orders").json() if x["id"] == oid)


# ORDER_TYPES restored (create + patch)
class TestOrderTypes:
    @pytest.mark.parametrize("tipo", ["Fabricación", "Diseño con molde", "Diseño solo cera", "STL", "Diseño",
                                      "Reparación", "Grabado", "Importación de máquinas", "Otro"])
    def test_create_with_tipo(self, ventas, created, tipo):
        o = mk(ventas, created, tipo=tipo)
        assert o["tipo"] == tipo

    def test_patch_tipo_and_invalid(self, ventas, created):
        o = mk(ventas, created, tipo="Fabricación")
        r = ventas.patch(f"{BASE_URL}/api/orders/{o['id']}", json={"tipo": "Diseño con molde"})
        assert r.status_code == 200 and r.json()["tipo"] == "Diseño con molde"
        assert get(ventas, o["id"])["tipo"] == "Diseño con molde"
        r = ventas.patch(f"{BASE_URL}/api/orders/{o['id']}", json={"tipo": "NoExiste"})
        assert r.status_code == 400


# Legacy import advance & route import
class TestImports:
    def test_legacy_import_advance(self, ventas, created):
        o = mk(ventas, created, cliente="TEST Legacy", descripcion="Cortadora", tipo="Importación de máquinas")
        r = ventas.patch(f"{BASE_URL}/api/orders/{o['id']}", json={"import_status": "Comprada (USA)"})
        assert r.status_code == 200 and r.json()["progreso"] == 17
        r = ventas.patch(f"{BASE_URL}/api/orders/{o['id']}", json={"import_status": "En Bodega USA"})
        d = r.json()
        assert d["import_status"] == "En Bodega USA" and d["progreso"] == 33 and d["stage"] == "Importación de máquinas"

    def test_route_import_avanzar(self, ventas, created):
        o = mk(ventas, created, tipo="Importación de máquinas", tipo_trabajo="importacion")
        r = ventas.post(f"{BASE_URL}/api/orders/{o['id']}/avanzar", json={})
        assert r.status_code == 200, r.text
        assert r.json()["paso"] == 1 and r.json()["progreso"] > 0


# Deliver / reopen / archive
class TestLifecycle:
    def test_deliver_reopen_archive(self, ventas, admin, created):
        o = mk(ventas, created, tipo="Fabricación")
        oid = o["id"]
        r = ventas.post(f"{BASE_URL}/api/orders/{oid}/reabrir")
        assert r.status_code == 400
        assert ventas.patch(f"{BASE_URL}/api/orders/{oid}", json={"stage": "Terminado", "progreso": 100}).status_code == 200
        r = ventas.patch(f"{BASE_URL}/api/orders/{oid}", json={"stage": "Entregado"})
        assert r.status_code == 200 and r.json()["stage"] == "Entregado"
        r = ventas.post(f"{BASE_URL}/api/orders/{oid}/reabrir")
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["stage"] == "Ventas" and d["progreso"] == 0
        assert any("reabierto" in (h.get("accion") or h.get("mensaje") or str(h)) for h in d.get("historial", [])), d.get("historial")
        g = get(ventas, oid)
        assert g["stage"] == "Ventas" and g["progreso"] == 0
        r = admin.delete(f"{BASE_URL}/api/orders/{oid}")
        assert r.status_code in (200, 204)
        assert all(x["id"] != oid for x in ventas.get(f"{BASE_URL}/api/orders").json())

    def test_worker_cannot_reopen(self, maria, ventas, created):
        o = mk(ventas, created)
        r = maria.post(f"{BASE_URL}/api/orders/{o['id']}/reabrir")
        assert r.status_code in (401, 403)

    def test_worker_mark_finished(self, maria, ventas, created):
        o = mk(ventas, created, tipo="Fabricación", asignado_a=maria.user["id"])
        if o.get("asignado_a") != maria.user["id"]:
            ventas.patch(f"{BASE_URL}/api/orders/{o['id']}", json={"asignado_a": maria.user["id"]})
        r = maria.patch(f"{BASE_URL}/api/orders/{o['id']}", json={"stage": "Terminado", "progreso": 100})
        assert r.status_code == 200, r.text
        assert r.json()["stage"] == "Terminado"


# PDF
class TestPdf:
    def test_pdf(self, ventas, created):
        o = mk(ventas, created, tipo="Fabricación", precio=500)
        r = ventas.get(f"{BASE_URL}/api/orders/{o['id']}/pdf")
        assert r.status_code == 200, r.text[:300]
        assert r.content[:4] == b"%PDF"

    def test_pdf_route_order(self, ventas, created):
        o = mk(ventas, created, tipo="Fabricación", tipo_trabajo="serie", precio=1200)
        r = ventas.get(f"{BASE_URL}/api/orders/{o['id']}/pdf")
        assert r.status_code == 200 and r.content[:4] == b"%PDF"
