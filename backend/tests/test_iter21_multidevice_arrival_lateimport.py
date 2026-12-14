# Iter21: multi-device push subscribe, fake device removal, arrival notice endpoint, late import admin alert, cron auth
import os
import time
import uuid
import base64
from datetime import datetime, timezone, timedelta
import pytest
import requests
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import serialization

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
CREDS = {"admin": ("admin@joyeria.com", "joyeria123"), "ventas": ("ventas@joyeria.com", "ventas123"),
         "maria": ("maria@joyeria.com", "maria123")}
CREATED = []
RUN = uuid.uuid4().hex[:6]


def login(role=None, email=None, pw=None):
    e, p = CREDS[role] if role else (email, pw)
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": e, "password": p}, timeout=30)
    assert r.status_code == 200, r.text
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {r.json()['token']}"})
    s.user = r.json()["user"]
    return s


def reg(tag):
    email = f"test_{tag}_{RUN}@example.com"
    r = requests.post(f"{BASE_URL}/api/auth/register", json={"email": email, "password": "test1234", "name": f"TEST_{tag}"})
    assert r.status_code == 200, r.text
    return login(email=email, pw="test1234")


def b64(b):
    return base64.urlsafe_b64encode(b).decode().rstrip("=")


def fake_sub(endpoint, exp=None):
    k = ec.generate_private_key(ec.SECP256R1())
    pub = k.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return {"endpoint": endpoint, "expirationTime": exp, "keys": {"p256dh": b64(pub), "auth": b64(os.urandom(16))}}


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
    return r.json()["items"]


# Multi-device subscribe
class TestMultiDevice:
    def test_two_devices_no_dup_and_move(self):
        u1, u2 = reg("push1"), reg("push2")
        e1 = f"https://fcm.googleapis.com/fcm/send/TEST_{RUN}_a"
        e2 = f"https://fcm.googleapis.com/fcm/send/TEST_{RUN}_b"
        r = u1.post(f"{BASE_URL}/api/notifications/subscribe", json=fake_sub(e1))
        assert r.status_code == 200 and r.json()["equipos"] == 1, r.text
        r = u1.post(f"{BASE_URL}/api/notifications/subscribe", json=fake_sub(e2, 1735689600000))
        assert r.status_code == 200 and r.json()["equipos"] == 2, r.text
        r = u1.post(f"{BASE_URL}/api/notifications/subscribe", json=fake_sub(e2, 1735689600000.5))
        assert r.json()["equipos"] == 2
        # same endpoint moved to u2 -> removed from u1
        r = u2.post(f"{BASE_URL}/api/notifications/subscribe", json=fake_sub(e2))
        assert r.json()["equipos"] == 1
        r = u1.post(f"{BASE_URL}/api/notifications/subscribe", json=fake_sub(e1))
        assert r.json()["equipos"] == 1, "moved endpoint should be removed from first user"

    def test_max_10(self):
        u = reg("push10")
        for i in range(12):
            r = u.post(f"{BASE_URL}/api/notifications/subscribe", json=fake_sub(f"https://fcm.googleapis.com/fcm/send/TEST_{RUN}_m{i}"))
        assert r.json()["equipos"] == 10

    def test_fake_devices_test_400_and_404_removed(self):
        u = reg("push404")
        # endpoint returning 404 from the app itself
        r = u.post(f"{BASE_URL}/api/notifications/subscribe", json=fake_sub(f"{BASE_URL}/api/TEST_nope_{RUN}"))
        assert r.json()["equipos"] == 1
        r = u.post(f"{BASE_URL}/api/notifications/subscribe", json=fake_sub(f"https://fcm.googleapis.com/fcm/send/TEST_{RUN}_x"))
        assert r.json()["equipos"] == 2
        r = u.post(f"{BASE_URL}/api/notifications/test")
        assert r.status_code == 400, r.text
        assert "detail" in r.json()
        # re-subscribe the fcm one: count reveals whether the 404 one was removed
        r = u.post(f"{BASE_URL}/api/notifications/subscribe", json=fake_sub(f"https://fcm.googleapis.com/fcm/send/TEST_{RUN}_x"))
        print("equipos after test send:", r.json()["equipos"])
        assert r.json()["equipos"] <= 1, "404 device should have been removed"


def make_import(admin, **kw):
    body = {"cliente": f"TEST_Import {RUN}", "descripcion": "TEST máquina láser", "precio": 100, "tipo_trabajo": "importacion",
            "telefono_cliente": "55551234", "proveedor": "TEST Prov"}
    body.update(kw)
    r = admin.post(f"{BASE_URL}/api/orders", json=body)
    assert r.status_code in (200, 201), r.text
    o = r.json()
    CREATED.append(o["id"])
    return o


def advance_to(admin, oid, target="Lista en Taller"):
    for _ in range(10):
        r = admin.post(f"{BASE_URL}/api/orders/{oid}/avanzar", json={})
        assert r.status_code == 200, r.text
        if r.json().get("paso_actual") == target:
            return r.json()
    raise AssertionError("could not reach target")


# Late import alert
class TestLateImport:
    def test_late_import_alert(self, admin, ventas):
        past = (datetime.now(timezone.utc) - timedelta(days=3)).isoformat()
        late = make_import(admin, fecha_llegada_estimada=past)
        arrived = make_import(admin, fecha_llegada_estimada=past, cliente=f"TEST_Arrived {RUN}")
        advance_to(admin, arrived["id"])
        r = admin.post(f"{BASE_URL}/api/orders/overdue/check")
        assert r.status_code == 200, r.text
        time.sleep(3)
        items = [i for i in inbox(admin) if i.get("titulo") == "Importación retrasada"]
        mine = [i for i in items if i.get("ref_id") == late["id"]]
        assert len(mine) == 1, items[:3]
        m = mine[0]["mensaje"]
        print(m)
        assert late["folio"] in m and "debía llegar el" in m and "días de retraso" in m and "Proveedor: TEST Prov" in m
        assert not [i for i in items if i.get("ref_id") == arrived["id"]]
        admin.post(f"{BASE_URL}/api/orders/overdue/check")
        time.sleep(3)
        assert len([i for i in inbox(admin) if i.get("titulo") == "Importación retrasada" and i.get("ref_id") == late["id"]]) == 1
        assert not [i for i in inbox(ventas) if i.get("titulo") == "Importación retrasada" and i.get("ref_id") == late["id"]]

    def test_future_not_alerted(self, admin):
        fut = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()
        o = make_import(admin, fecha_llegada_estimada=fut, cliente=f"TEST_Future {RUN}")
        admin.post(f"{BASE_URL}/api/orders/overdue/check")
        time.sleep(3)
        assert not [i for i in inbox(admin) if i.get("titulo") == "Importación retrasada" and i.get("ref_id") == o["id"]]


# Arrival notice endpoint + advance message
class TestArrivalNotice:
    def test_arrival_notice(self, admin, maria):
        o = make_import(admin, cliente=f"TEST_Aviso {RUN}")
        o = advance_to(admin, o["id"])
        assert o["paso_actual"] == "Lista en Taller" and not o.get("aviso_llegada_at")
        r = maria.post(f"{BASE_URL}/api/orders/{o['id']}/aviso-llegada")
        assert r.status_code == 403
        r = admin.post(f"{BASE_URL}/api/orders/{o['id']}/aviso-llegada")
        assert r.status_code == 200, r.text
        assert r.json().get("aviso_llegada_at")
        g = r.json()
        assert any("Aviso de llegada enviado" in (h.get("accion") or h.get("texto") or str(h)) for h in g.get("historial", []))

    def test_non_import_400_and_404(self, admin):
        r = admin.post(f"{BASE_URL}/api/orders", json={"cliente": f"TEST_NoImp {RUN}", "descripcion": "TEST anillo", "precio": 10})
        oid = r.json()["id"]
        CREATED.append(oid)
        assert admin.post(f"{BASE_URL}/api/orders/{oid}/aviso-llegada").status_code == 400
        assert admin.post(f"{BASE_URL}/api/orders/nope-{RUN}/aviso-llegada").status_code == 404

    def test_advance_message_whatsapp(self, ventas):
        # ventas receives import notifications from admin's advances above
        time.sleep(2)
        msgs = [i["mensaje"] for i in inbox(ventas) if "Lista en Taller" in (i.get("mensaje") or "") and RUN]
        print(msgs[:3])
        assert any("avisa al cliente por WhatsApp" in m for m in msgs)


# Regression: cron auth
class TestCron:
    def test_cron_no_bearer(self):
        assert requests.post(f"{BASE_URL}/api/cron/overdue-summary", json={}).status_code == 401

    def test_cron_with_secret(self):
        s = os.environ.get("WEBHOOK_CRON_SECRET")
        if not s:
            pytest.skip("no secret")
        r = requests.post(f"{BASE_URL}/api/cron/overdue-summary", json={}, headers={"Authorization": f"Bearer {s}",
                          "X-Webhook-Id": f"TEST_{RUN}"})
        assert r.status_code in (200, 202), r.text
