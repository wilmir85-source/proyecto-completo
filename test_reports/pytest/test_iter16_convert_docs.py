# Iteration 16: proforma -> pedido conversion, client documents endpoint, money format in work-order PDF
import io
import requests
import pytest
from pypdf import PdfReader

BASE = "http://localhost:8002"
MJ3 = "cf224929-3d9e-4592-9f5d-212173ef9752"
CREATED = {}


def login(email, pw):
    r = requests.post(f"{BASE}/api/auth/login", json={"email": email, "password": pw})
    if r.status_code != 200:
        return None
    ses = requests.Session()
    ses.headers["Authorization"] = f"Bearer {r.json()['token']}"
    return ses


@pytest.fixture(scope="module")
def s():
    ses = login("admin@joyeria.com", "joyeria123")
    assert ses
    return ses


def _text(content):
    return "\n".join(p.extract_text() for p in PdfReader(io.BytesIO(content)).pages)


# Conversion: create proforma, convert, verify order
def test_convert_flow(s):
    r = s.post(f"{BASE}/api/proformas", json={
        "cliente": {"nombre": "TEST_ConvAPI", "telefono": "55500011", "direccion": "Zona 1"},
        "items": [{"nombre": "TEST_Maq A", "descripcion": "desc", "precio_q": 1000.50, "tipo": "stock", "tiempo_entrega": "Inmediato"},
                  {"nombre": "TEST_Maq B", "descripcion": "", "precio_q": 1234.25, "tipo": "importacion", "tiempo_entrega": "30 días"}],
        "descuento": {"tipo": "porcentaje", "valor": 0, "monto": 0}, "abono_pagado": 0, "vigencia_dias": 15})
    assert r.status_code in (200, 201), r.text
    p = r.json()
    CREATED["pid"] = p["id"]
    print("proforma", p["folio"], p.get("total_general"), p.get("anticipo_50"))
    c = s.post(f"{BASE}/api/proformas/{p['id']}/convertir")
    assert c.status_code == 200, c.text
    d = c.json()
    print(d)
    CREATED["oid"] = d["pedido_id"]
    assert d["pedido_folio"].startswith("MJ-")
    assert abs(d["anticipo"] - 1117.38) < 0.011 or abs(d["anticipo"] - 1117.37) < 0.011
    o = s.get(f"{BASE}/api/orders/{d['pedido_id']}").json()
    print({k: o.get(k) for k in ("folio", "stage", "precio", "abonado", "saldo", "descripcion", "cliente", "telefono_cliente", "cliente_id")})
    print(o.get("notas"))
    assert o["stage"] == "Ventas"
    assert abs(o["precio"] - 2234.75) < 0.001
    assert abs(o["abonado"] + o["saldo"] - 2234.75) < 0.011
    assert o["descripcion"].startswith(f"Proforma {p['folio']}")
    assert "TEST_Maq A" in o["notas"] and "Q 1,000.50" in o["notas"]
    pp = s.get(f"{BASE}/api/proformas/{p['id']}").json()
    assert pp["pedido_id"] == d["pedido_id"] and pp["estado"] == "Aceptada"


def test_convert_again_409(s):
    r = s.post(f"{BASE}/api/proformas/{CREATED['pid']}/convertir")
    print(r.status_code, r.text)
    assert r.status_code == 409


def test_convert_404(s):
    assert s.post(f"{BASE}/api/proformas/nonexistent-xyz/convertir").status_code == 404


def test_order_pdf_money_format(s):
    r = s.get(f"{BASE}/api/orders/{CREATED['oid']}/pdf")
    assert r.status_code == 200
    t = _text(r.content)
    print([l for l in t.splitlines() if "Q" in l])
    assert "Q 2,234.75" in t
    assert "Q2" not in t.replace("Q 2", "")


def test_mj3_pdf_money(s):
    t = _text(s.get(f"{BASE}/api/orders/{MJ3}/pdf").content)
    lines = [l for l in t.splitlines() if "Q" in l]
    print(lines)
    import re
    assert not re.search(r"Q\d", t)


# Client documents
def test_client_documents(s):
    clients = s.get(f"{BASE}/api/clients").json()
    lst = clients if isinstance(clients, list) else clients.get("items", clients.get("clients", []))
    c = next(x for x in lst if x["nombre"] == "TEST_Entregado")
    CREATED["cid"] = c["id"]
    r = s.get(f"{BASE}/api/clients/{c['id']}/documentos")
    assert r.status_code == 200
    d = r.json()
    print([(x["folio"], x.get("tipo"), x.get("folio_pedido"), x.get("total")) for x in d["recibos"]])
    print([(x["folio"], x.get("pedido_folio")) for x in d["proformas"]])
    assert all("firma" not in x for x in d["recibos"])
    assert all("_id" not in x for x in d["recibos"] + d["proformas"])
    assert any(x["folio_pedido"] == "MJ-0003" for x in d["recibos"])


def test_client_documents_404(s):
    assert s.get(f"{BASE}/api/clients/nope-123/documentos").status_code == 404


def test_client_documents_non_staff():
    w = login("maria@joyeria.com", "maria123")
    if not w:
        pytest.skip("no trabajador user")
    r = w.get(f"{BASE}/api/clients/{CREATED['cid']}/documentos")
    print(r.status_code)
    assert r.status_code == 403
    assert requests.get(f"{BASE}/api/clients/{CREATED['cid']}/documentos").status_code in (401, 403)


def test_cleanup(s):
    # delete created order and proforma
    print("del order", s.delete(f"{BASE}/api/orders/{CREATED['oid']}").status_code)
    print("del proforma", s.delete(f"{BASE}/api/proformas/{CREATED['pid']}").status_code)
