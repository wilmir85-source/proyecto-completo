# Iter19: in-app inbox notifications on order creation, import orders (fields + stage notifications), overdue check/dedupe
import os
import time
from datetime import datetime, timezone, timedelta
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
CREDS = {"admin": ("admin@joyeria.com", "joyeria123"), "ventas": ("ventas@joyeria.com", "ventas123"),
         "maria": ("maria@joyeria.com", "maria123")}
CREATED = []


def login(role):
    e, p = CREDS[role]
    t0 = time.time()
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": e, "password": p}, timeout=30)
    assert r.status_code == 200, r.text
    d = r.json()
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {d['token']}"})
    s.user = d["user"]
    s.login_secs = time.time() - t0
    return s


@pytest.fixture(scope="module")
def admin():
    return login("admin")


@pytest.fixture(scope="module")
def ventas():
    return login("ventas")


@pytest.fixture(scope="module")
def maria():
    return login("maria")


@pytest.fixture(scope="module", autouse=True)
def cleanup():
    yield
    s = login("admin")
    for oid in CREATED:
        s.delete(f"{BASE_URL}/api/orders/{oid}")


def inbox(s):
    r = s.get(f"{BASE_URL}/api/notifications/inbox")
    assert r.status_code == 200
    return r.json()


def wait_msg(s, needle, tries=10):
    for _ in range(tries):
        items = [i for i in inbox(s)["items"] if needle in i["mensaje"]]
        if items:
            return items
        time.sleep(0.7)
    return []


# Login works for all accounts and is fast (overdue check runs in background)
class TestLogin:
    @pytest.mark.parametrize("role", ["admin", "ventas", "maria"])
    def test_login(self, role):
        s = login(role)
        assert s.user["email"] == CREDS[role][0]
        assert s.login_secs < 5


# Order creation notification
class TestCreateNotify:
    def test_create_notifies_creator_and_staff(self, ventas, admin):
        r = ventas.post(f"{BASE_URL}/api/orders", json={"cliente": "TEST_Notif", "descripcion": "TEST anillo",
                                                         "tipo_trabajo": "fabricacion", "asignado_a": admin.user["id"]})
        if r.status_code == 400:  # fallback in case work type code differs
            r = ventas.post(f"{BASE_URL}/api/orders", json={"cliente": "TEST_Notif", "descripcion": "TEST anillo"})
        assert r.status_code == 200, r.text
        o = r.json(); CREATED.append(o["id"])
        assert o["folio"].startswith("MJ-")
        a = wait_msg(admin, o["folio"])
        assert a and a[0]["tipo"] == "creado" and a[0]["leida"] is False
        v = wait_msg(ventas, o["folio"])
        assert v, "creator (include_actor) did not get notification"

    def test_mark_read(self, admin):
        d = inbox(admin)
        unread = [i for i in d["items"] if not i["leida"]]
        if not unread:
            pytest.skip("no unread")
        r = admin.post(f"{BASE_URL}/api/notifications/inbox/{unread[0]['id']}/read")
        assert r.status_code == 200
        d2 = inbox(admin)
        assert d2["no_leidas"] == d["no_leidas"] - 1


# Import orders
class TestImport:
    def test_import_create_fields_and_notifications(self, ventas, admin, maria):
        r = ventas.post(f"{BASE_URL}/api/orders", json={"cliente": "TEST_Import", "descripcion": "TEST laser",
                                                         "tipo_trabajo": "importacion", "proveedor": "TEST Rio Grande",
                                                         "costo_estimado": 8500.5, "fecha_llegada_estimada": "2027-01-15"})
        assert r.status_code == 200, r.text
        o = r.json(); CREATED.append(o["id"])
        g = [x for x in admin.get(f"{BASE_URL}/api/orders").json() if x["id"] == o["id"]][0]
        assert g["proveedor"] == "TEST Rio Grande" and g["costo_estimado"] == 8500.5
        assert g["fecha_llegada_estimada"] == "2027-01-15"
        a = wait_msg(admin, f"Nueva importación {o['folio']}")
        assert a and a[0]["tipo"] == "importacion"
        if maria.user.get("departamento") == "Importación de máquinas":
            assert wait_msg(maria, f"Nueva importación {o['folio']}")
        TestImport.oid, TestImport.folio = o["id"], o["folio"]

    def test_import_advance_notifications(self, ventas, admin, maria):
        oid, folio = TestImport.oid, TestImport.folio
        steps = ["Comprada (USA)", "En Bodega USA"]
        for st in steps:
            r = admin.post(f"{BASE_URL}/api/orders/{oid}/avanzar", json={})
            assert r.status_code == 200, r.text
            msg = f"📦 Importación {folio} avanzó a {st}"
            assert wait_msg(ventas, msg), f"ventas missing: {msg}"
            if maria.user.get("departamento") == "Importación de máquinas":
                assert wait_msg(maria, msg), f"maria missing: {msg}"
            # actor excluded
            assert not [i for i in inbox(admin)["items"] if msg in i["mensaje"]]


# Overdue
class TestOverdue:
    def test_overdue_check_and_dedupe(self, ventas, admin, maria):
        past = (datetime.now(timezone.utc) - timedelta(days=3)).isoformat()
        r = ventas.post(f"{BASE_URL}/api/orders", json={"cliente": "TEST_Late", "descripcion": "TEST atraso",
                                                         "fecha_entrega": past, "asignado_a": maria.user["id"]})
        assert r.status_code == 200, r.text
        o = r.json(); CREATED.append(o["id"])
        r1 = maria.post(f"{BASE_URL}/api/orders/overdue/check")
        assert r1.status_code == 200
        d = r1.json()
        assert isinstance(d["mios"], int) and isinstance(d["pedidos"], list)
        assert o["id"] in [p["id"] for p in d["pedidos"]]
        needle = f"Tu pedido {o['folio']} está atrasado"
        m = wait_msg(maria, needle); a = wait_msg(admin, needle); v = wait_msg(ventas, needle)
        assert m and a and v
        assert "3 días" in m[0]["mensaje"] and "Responsable: María" in m[0]["mensaje"]
        # second call -> no dupes
        admin.post(f"{BASE_URL}/api/orders/overdue/check")
        time.sleep(1.5)
        assert len([i for i in inbox(maria)["items"] if needle in i["mensaje"]]) == 1
        assert len([i for i in inbox(admin)["items"] if needle in i["mensaje"]]) == 1

    def test_overdue_unauth(self):
        assert requests.post(f"{BASE_URL}/api/orders/overdue/check").status_code in (401, 403)


# Regression
class TestRegression:
    def test_normal_route_advance(self, admin):
        r = admin.post(f"{BASE_URL}/api/orders", json={"cliente": "TEST_Reg", "descripcion": "TEST reg", "tipo_trabajo": "stl"})
        assert r.status_code == 200, r.text
        o = r.json(); CREATED.append(o["id"])
        r2 = admin.post(f"{BASE_URL}/api/orders/{o['id']}/avanzar", json={})
        assert r2.status_code == 200, r2.text
        assert r2.json()["paso"] == 1
