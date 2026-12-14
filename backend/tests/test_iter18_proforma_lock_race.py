# Iteration 18: proforma convertir race (one 200, rest 409) + locked state fields
import os
import concurrent.futures as cf
import requests
import pytest

BASE = os.environ.get("ITER_BACKEND_URL", "http://localhost:8002").rstrip("/")


@pytest.fixture(scope="module")
def hdr():
    r = requests.post(f"{BASE}/api/auth/login", json={"email": "admin@joyeria.com", "password": "joyeria123"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['token']}"}


def _create(hdr, name):
    r = requests.post(f"{BASE}/api/proformas", headers=hdr, json={
        "cliente": {"nombre": name, "telefono": "", "direccion": ""},
        "items": [{"nombre": "TEST_M", "descripcion": "", "precio_q": 1000.5, "tipo": "stock", "tiempo_entrega": "Inmediato"}],
        "descuento": {"tipo": "porcentaje", "valor": 0, "monto": 0}, "abono_pagado": 0, "vigencia_dias": 15})
    assert r.status_code == 200, r.text
    return r.json()


@pytest.mark.parametrize("n", [6, 10])
def test_parallel_convert_single_winner(hdr, n):
    p = _create(hdr, f"TEST_Race18_{n}")
    with cf.ThreadPoolExecutor(n) as ex:
        codes = list(ex.map(lambda _: requests.post(f"{BASE}/api/proformas/{p['id']}/convertir", headers=hdr).status_code, range(n)))
    assert codes.count(200) == 1 and codes.count(409) == n - 1, codes
    g = requests.get(f"{BASE}/api/proformas/{p['id']}", headers=hdr).json()
    assert g["pedido_folio"] and g["pedido_id"] and not g.get("convirtiendo")
    again = requests.post(f"{BASE}/api/proformas/{p['id']}/convertir", headers=hdr)
    assert again.status_code == 409 and g["pedido_folio"] in again.json()["detail"]
