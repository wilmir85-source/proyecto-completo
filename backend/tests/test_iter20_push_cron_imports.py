# Iter20: VAPID key, push subscribe/test, cron overdue-summary (auth, per-worker, staff grouped, idempotency), regression
import os
import time
import uuid
from datetime import datetime, timezone, timedelta
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
SECRET = os.environ.get("WEBHOOK_CRON_SECRET")
CREDS = {"admin": ("admin@joyeria.com", "joyeria123"), "ventas": ("ventas@joyeria.com", "ventas123"),
         "maria": ("maria@joyeria.com", "maria123")}
CREATED = []
TEST_EMAIL = f"test_push_{uuid.uuid4().hex[:6]}@example.com"


def login(role=None, email=None, pw=None):
    e, p = CREDS[role] if role else (email, pw)
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": e, "password": p}, timeout=30)
    assert r.status_code == 200, r.text
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {r.json()['token']}"})
    s.user = r.json()["user"]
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


@pytest.fixture(scope="module")
def testuser():
    r = requests.post(f"{BASE_URL}/api/auth/register", json={"email": TEST_EMAIL, "password": "test1234", "name": "TEST_Push"})
    assert r.status_code == 200, r.text
    return login(email=TEST_EMAIL, pw="test1234")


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


def cron(rid=None, token=None, body=None):
    h = {"Content-Type": "application/json"}
    if token is not None:
        h["Authorization"] = f"Bearer {token}"
    if rid:
        h["X-Webhook-Id"] = rid
    return requests.post(f"{BASE_URL}/api/cron/overdue-summary", json=body or {}, headers=h, timeout=30)


# VAPID public key
class TestVapid:
    def test_key_stable(self):
        k = [requests.get(f"{BASE_URL}/api/notifications/vapid-public-key").json()["key"] for _ in range(3)]
        assert len(set(k)) == 1 and len(k[0]) == 87
        assert all(c.isalnum() or c in "-_" for c in k[0])
        with open("/tmp/vapid_key_before.txt", "w") as f:
            f.write(k[0])


# Subscribe + test push with fake endpoint (uses TEST user, never real accounts)
class TestSubscribe:
    def test_subscribe_and_test(self, testuser, admin):
        sub = {"endpoint": f"https://fcm.googleapis.com/fcm/send/TEST_{uuid.uuid4().hex}",
               "keys": {"p256dh": "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
                        "auth": "tBHItJI5svbpez7KI4CCXg"}}
        r = testuser.post(f"{BASE_URL}/api/notifications/subscribe", json=sub)
        assert r.status_code == 200 and r.json()["ok"] is True
        r2 = testuser.post(f"{BASE_URL}/api/notifications/test")
        assert r2.status_code == 400, r2.text
        assert "detail" in r2.json()
        # backend still alive
        assert requests.get(f"{BASE_URL}/api/notifications/vapid-public-key").status_code == 200

    def test_subscribe_unauth(self):
        r = requests.post(f"{BASE_URL}/api/notifications/subscribe", json={"endpoint": "x", "keys": {}})
        assert r.status_code in (401, 403)


# Cron overdue summary
class TestCronOverdue:
    def test_unauthorized(self):
        assert cron(token=None).status_code == 401
        assert cron(token="wrong-secret").status_code == 401

    def test_summary_recipients_and_idempotency(self, admin, ventas, maria):
        assert SECRET, "WEBHOOK_CRON_SECRET not exported to test env"
        past = (datetime.now(timezone.utc) - timedelta(days=4)).isoformat()
        r = ventas.post(f"{BASE_URL}/api/orders", json={"cliente": "TEST_SumMaria", "descripcion": "TEST resumen",
                                                         "fecha_entrega": past, "asignado_a": maria.user["id"]})
        assert r.status_code == 200, r.text
        om = r.json(); CREATED.append(om["id"])
        r = ventas.post(f"{BASE_URL}/api/orders", json={"cliente": "TEST_SumOther", "descripcion": "TEST resumen otro",
                                                         "fecha_entrega": past, "asignado_a": admin.user["id"]})
        assert r.status_code == 200, r.text
        oo = r.json(); CREATED.append(oo["id"])
        rid = f"TEST-{uuid.uuid4().hex}"
        r1 = cron(rid, SECRET)
        assert r1.status_code == 200 and r1.json() == {"accepted": True}
        time.sleep(6)
        mi = [i for i in inbox(maria) if i["titulo"] == "Resumen de atrasos de hoy" and om["folio"] in i["mensaje"]]
        assert len(mi) == 1, "maria did not get her summary"
        assert oo["folio"] not in mi[0]["mensaje"], "maria got someone else's order"
        assert "4 días" in mi[0]["mensaje"]
        for s in (admin, ventas):
            g = [i for i in inbox(s) if i["titulo"] == "Resumen de atrasos por departamento" and om["folio"] in i["mensaje"]]
            assert len(g) == 1, f"{s.user['email']} missing grouped summary"
            assert oo["folio"] in g[0]["mensaje"]
            assert "Ventas (" in g[0]["mensaje"]
            assert not [i for i in inbox(s) if i["titulo"] == "Resumen de atrasos de hoy" and om["folio"] in i["mensaje"]]
        # idempotency: same id again
        r2 = cron(rid, SECRET)
        assert r2.status_code == 200
        time.sleep(4)
        assert len([i for i in inbox(maria) if i["titulo"] == "Resumen de atrasos de hoy" and om["folio"] in i["mensaje"]]) == 1
        assert len([i for i in inbox(admin) if i["titulo"] == "Resumen de atrasos por departamento" and om["folio"] in i["mensaje"]]) == 1


# Regression
class TestRegression:
    @pytest.mark.parametrize("role", ["admin", "ventas", "maria"])
    def test_login(self, role):
        assert login(role).user["email"] == CREDS[role][0]

    def test_overdue_check_counter(self, maria):
        r = maria.post(f"{BASE_URL}/api/orders/overdue/check")
        assert r.status_code == 200 and isinstance(r.json()["mios"], int)
