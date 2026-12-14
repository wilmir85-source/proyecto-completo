# Iter14: receipts (entrega/cancelacion), proformas vigencia, order PDF client specs box
import io
import os
import re
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
ACTIVE = "c770597e-794e-4ef9-9551-18d262e969b4"     # MJ-0077
DELIVERED = "f68adcb8-57e4-4f9b-9314-7e358c2b0b17"  # MJ-0078
ARCHIVED = "7be2670b-fa0a-4734-b2f8-53936ce2fe23"   # MJ-0075
PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="


def login(email, pw):
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": email, "password": pw})
    if r.status_code != 200:
        pytest.skip(f"login failed {email}")
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {r.json()['token']}"
    return s


@pytest.fixture(scope="module")
def admin():
    return login("admin@joyeria.com", "joyeria123")


@pytest.fixture(scope="module")
def worker():
    return login("maria@joyeria.com", "maria123")


# ---- Receipts ----
class TestReceipts:
    def test_entrega_delivered_and_increment(self, admin):
        r1 = admin.post(f"{BASE_URL}/api/receipts", json={"order_id": DELIVERED, "tipo": "entrega", "firma": PNG, "firmante": "TEST_Firmante"})
        assert r1.status_code == 200, r1.text
        d1 = r1.json()
        assert re.fullmatch(r"REC-\d{4}", d1["folio"])
        assert d1["tipo"] == "entrega" and d1["order_id"] == DELIVERED and d1["firmante"] == "TEST_Firmante"
        assert "_id" not in d1
        r2 = admin.post(f"{BASE_URL}/api/receipts", json={"order_id": DELIVERED, "tipo": "entrega"})
        assert r2.status_code == 200
        assert int(r2.json()["folio"][4:]) == int(d1["folio"][4:]) + 1
        # GET single includes firma
        g = admin.get(f"{BASE_URL}/api/receipts/{d1['id']}")
        assert g.status_code == 200 and g.json()["firma"] == PNG
        # list excludes firma; filter by order
        lst = admin.get(f"{BASE_URL}/api/receipts", params={"order_id": DELIVERED}).json()
        assert all(x["order_id"] == DELIVERED for x in lst)
        assert all("firma" not in x for x in lst)
        assert d1["id"] in [x["id"] for x in lst]

    def test_cancelacion_archived(self, admin):
        r = admin.post(f"{BASE_URL}/api/receipts", json={"order_id": ARCHIVED, "tipo": "cancelacion"})
        assert r.status_code == 200, r.text
        assert r.json()["tipo"] == "cancelacion"

    def test_invalid_types(self, admin):
        assert admin.post(f"{BASE_URL}/api/receipts", json={"order_id": ACTIVE, "tipo": "entrega"}).status_code == 400
        assert admin.post(f"{BASE_URL}/api/receipts", json={"order_id": ACTIVE, "tipo": "cancelacion"}).status_code == 400
        assert admin.post(f"{BASE_URL}/api/receipts", json={"order_id": DELIVERED, "tipo": "cancelacion"}).status_code == 400
        assert admin.post(f"{BASE_URL}/api/receipts", json={"order_id": DELIVERED, "tipo": "foo"}).status_code == 422
        assert admin.post(f"{BASE_URL}/api/receipts", json={"order_id": "nope", "tipo": "entrega"}).status_code == 404

    def test_invalid_firma(self, admin):
        r = admin.post(f"{BASE_URL}/api/receipts", json={"order_id": DELIVERED, "tipo": "entrega", "firma": "data:image/jpeg;base64,xxx"})
        assert r.status_code == 400

    def test_get_404(self, admin):
        assert admin.get(f"{BASE_URL}/api/receipts/nope").status_code == 404

    def test_auth(self, worker):
        # HTTPBearer app-wide returns 403 "Not authenticated" when no token
        assert requests.get(f"{BASE_URL}/api/receipts").status_code in (401, 403)
        assert worker.get(f"{BASE_URL}/api/receipts").status_code == 403
        assert worker.post(f"{BASE_URL}/api/receipts", json={"order_id": DELIVERED, "tipo": "entrega"}).status_code == 403


# ---- Proformas ----
class TestProformas:
    def payload(self, **kw):
        p = {"cliente": {"nombre": "TEST_Cliente Prof", "telefono": "55551234"},
             "items": [{"nombre": "TEST_Fundidora", "precio_q": 1000, "tipo": "importacion", "tiempo_entrega": "12 días"}]}
        p.update(kw)
        return p

    def test_siguiente_and_create(self, admin):
        nxt = admin.get(f"{BASE_URL}/api/proformas/siguiente")
        assert nxt.status_code == 200 and re.fullmatch(r"PROF-\d{4}-\d{3,}", nxt.json()["numero_proforma"])
        r = admin.post(f"{BASE_URL}/api/proformas", json=self.payload())
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["vigencia_dias"] == 15 and "fecha_vigencia" in d
        assert d["total_general"] == 1000 and d["anticipo_50"] == 500
        lst = admin.get(f"{BASE_URL}/api/proformas").json()
        assert d["id"] in [x["id"] for x in lst]
        assert admin.get(f"{BASE_URL}/api/proformas/{d['id']}").json()["numero_proforma"] == d["numero_proforma"]

    def test_vigencia_custom(self, admin):
        from datetime import datetime
        d = admin.post(f"{BASE_URL}/api/proformas", json=self.payload(vigencia_dias=30)).json()
        delta = datetime.fromisoformat(d["fecha_vigencia"]) - datetime.fromisoformat(d["fecha_creacion"])
        assert delta.days == 30

    def test_vigencia_bounds(self, admin):
        assert admin.post(f"{BASE_URL}/api/proformas", json=self.payload(vigencia_dias=0)).status_code == 422
        assert admin.post(f"{BASE_URL}/api/proformas", json=self.payload(vigencia_dias=366)).status_code == 422


# ---- Order PDF specs box ----
class TestOrderPdf:
    def test_pdf_specs(self, admin):
        r = admin.get(f"{BASE_URL}/api/orders/{ACTIVE}/pdf")
        assert r.status_code == 200
        import pymupdf
        text = pymupdf.open(stream=r.content, filetype="pdf")[0].get_text()
        print(text[:1500])
        assert "ESPECIFICACIONES DEL CLIENTE" in text
        assert "[RUTA:" not in text
        assert "Esmeralda" in text or "Oro" in text
