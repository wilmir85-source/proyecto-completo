# Iteration 22: legacy import (no tipo_trabajo) advance -> stage/progreso sync + single notification
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
STEPS = ["Comprada (USA)", "En Bodega USA", "En Vuelo a GT", "En Aduana (GT)", "Lista en Taller", "Entregada al Cliente"]


def login(email, pw):
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": email, "password": pw})
    assert r.status_code == 200, r.text
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {r.json()['token']}"})
    return s


@pytest.fixture(scope="module")
def admin():
    return login("admin@joyeria.com", "joyeria123")


@pytest.fixture(scope="module")
def ventas():
    return login("ventas@joyeria.com", "ventas123")


@pytest.fixture(scope="module")
def created(admin):
    ids = []
    yield ids
    for i in ids:
        admin.delete(f"{BASE_URL}/api/orders/{i}")


def inbox_for(sess, order_id):
    items = sess.get(f"{BASE_URL}/api/notifications/inbox").json()["items"]
    return [n for n in items if n.get("ref_id") == order_id]


class TestLegacyImport:
    def test_full_advance_sequence(self, admin, ventas, created):
        r = ventas.post(f"{BASE_URL}/api/orders", json={"cliente": "TEST Legacy", "descripcion": "Cortadora", "tipo": "Importación de máquinas"})
        assert r.status_code == 200, r.text
        o = r.json()
        created.append(o["id"])
        assert o["stage"] == "Ventas" and o["progreso"] == 0 and not o.get("tipo_trabajo")
        time.sleep(1.5)
        base = len(inbox_for(admin, o["id"]))
        expected = {"Comprada (USA)": ("Importación de máquinas", 17), "En Bodega USA": ("Importación de máquinas", 33),
                    "En Vuelo a GT": ("Importación de máquinas", 50), "En Aduana (GT)": ("Importación de máquinas", 67),
                    "Lista en Taller": ("Terminado", 100), "Entregada al Cliente": ("Entregado", 100)}
        for step in STEPS:
            r = ventas.patch(f"{BASE_URL}/api/orders/{o['id']}", json={"import_status": step})
            assert r.status_code == 200, r.text
            d = r.json()
            assert d["import_status"] == step
            assert (d["stage"], d["progreso"]) == expected[step], (step, d["stage"], d["progreso"])
            g = admin.get(f"{BASE_URL}/api/orders").json()
            go = next(x for x in g if x["id"] == o["id"])
            assert go["stage"] == expected[step][0] and go["progreso"] == expected[step][1]
            time.sleep(1.5)
            notes = inbox_for(admin, o["id"])
            new = notes[: len(notes) - base]
            base = len(notes)
            assert len(new) == 1, (step, [n["mensaje"] for n in new])
            if step == "Entregada al Cliente":
                assert new[0]["tipo"] == "entregado"
            else:
                assert step in new[0]["mensaje"] and "📦 Importación" in new[0]["mensaje"], new[0]["mensaje"]

    def test_explicit_stage_not_overridden(self, ventas, created):
        r = ventas.post(f"{BASE_URL}/api/orders", json={"cliente": "TEST Legacy2", "descripcion": "Pulidora", "tipo": "Importación de máquinas"})
        oid = r.json()["id"]
        created.append(oid)
        r = ventas.patch(f"{BASE_URL}/api/orders/{oid}", json={"import_status": "En Vuelo a GT", "stage": "Ventas"})
        assert r.status_code == 200
        assert r.json()["stage"] == "Ventas"

    def test_route_import_regression(self, ventas, created):
        r = ventas.post(f"{BASE_URL}/api/orders", json={"cliente": "TEST RouteImp", "descripcion": "Laser", "tipo": "Importación de máquinas", "tipo_trabajo": "importacion"})
        assert r.status_code == 200, r.text
        o = r.json()
        created.append(o["id"])
        prev = o["progreso"]
        for _ in range(3):
            r = ventas.post(f"{BASE_URL}/api/orders/{o['id']}/avanzar", json={})
            assert r.status_code == 200, r.text
            d = r.json()
            assert d["progreso"] > prev
            prev = d["progreso"]
        assert d["paso_actual"] == "En Vuelo a GT"

    def test_non_import_stage_change(self, ventas, created):
        r = ventas.post(f"{BASE_URL}/api/orders", json={"cliente": "TEST NonImp", "descripcion": "Anillo", "tipo": "Fabricación"})
        oid = r.json()["id"]
        created.append(oid)
        r = ventas.patch(f"{BASE_URL}/api/orders/{oid}", json={"stage": "Ceras"})
        assert r.status_code == 200 and r.json()["stage"] == "Ceras"
        # import_status on non-import should not move stage
        r = ventas.patch(f"{BASE_URL}/api/orders/{oid}", json={"import_status": "En Vuelo a GT"})
        assert r.json()["stage"] == "Ceras"
