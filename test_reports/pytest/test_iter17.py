# Iteration 17: race fix on convertir, phone-based client linking, history log format
import requests, concurrent.futures as cf, pytest
B = "http://localhost:8002"
T = requests.post(f"{B}/api/auth/login", json={"email": "admin@joyeria.com", "password": "joyeria123"}).json()["token"]
H = {"Authorization": f"Bearer {T}"}
CREATED_ORDERS = []
CREATED_PROF = []


def mk_prof(nombre, tel="", precio=100):
    r = requests.post(f"{B}/api/proformas", headers=H, json={"cliente": {"nombre": nombre, "telefono": tel, "direccion": ""},
        "items": [{"nombre": "TEST_R", "descripcion": "", "precio_q": precio, "tipo": "stock", "tiempo_entrega": "Inmediato"}],
        "descuento": {"tipo": "porcentaje", "valor": 0, "monto": 0}, "abono_pagado": 0, "vigencia_dias": 15})
    assert r.status_code == 200, r.text
    CREATED_PROF.append(r.json()["id"])
    return r.json()


@pytest.mark.parametrize("n", [5, 8])
def test_race_parallel_convert(n):
    p = mk_prof("TEST_Race17")
    before = len([o for o in requests.get(f"{B}/api/orders", headers=H).json() if p["folio"] in (o.get("descripcion") or "")])
    with cf.ThreadPoolExecutor(n) as ex:
        rs = list(ex.map(lambda _: requests.post(f"{B}/api/proformas/{p['id']}/convertir", headers=H), range(n)))
    codes = sorted(r.status_code for r in rs)
    oks = [r.json() for r in rs if r.status_code == 200]
    CREATED_ORDERS.extend(o["pedido_id"] for o in oks)
    print(p["folio"], codes)
    assert codes.count(200) == 1 and codes.count(409) == n - 1
    orders = [o for o in requests.get(f"{B}/api/orders", headers=H).json() if p["folio"] in (o.get("descripcion") or "")]
    assert len(orders) - before == 1
    assert orders[0]["abonado"] == 50.0 and len(orders[0]["abonos"]) == 1
    pf = requests.get(f"{B}/api/proformas/{p['id']}", headers=H).json()
    assert pf["pedido_id"] == oks[0]["pedido_id"] and "convirtiendo" not in pf
    r = requests.post(f"{B}/api/proformas/{p['id']}/convertir", headers=H)
    assert r.status_code == 409 and oks[0]["pedido_folio"] in r.json()["detail"]


def test_phone_link_and_history_format():
    clients = requests.get(f"{B}/api/clients", headers=H).json()
    ent = next(c for c in clients if c["nombre"] == "TEST_Entregado")
    print("client tel", ent.get("telefono"))
    p = mk_prof("Otro Nombre", "55512345", 1000.50)
    r = requests.post(f"{B}/api/proformas/{p['id']}/convertir", headers=H)
    assert r.status_code == 200
    CREATED_ORDERS.append(r.json()["pedido_id"])
    assert r.json()["anticipo"] == 500.25
    o = requests.get(f"{B}/api/orders/{r.json()['pedido_id']}", headers=H).json()
    assert o["cliente_id"] == ent["id"]
    hist = [h.get("accion") or h.get("texto") or str(h) for h in o["historial"]]
    print(hist)
    assert any("Abono Q 500.25" in h for h in hist)


def test_404_unknown():
    assert requests.post(f"{B}/api/proformas/nope-xyz/convertir", headers=H).status_code == 404


def test_zz_cleanup():
    for oid in CREATED_ORDERS:
        print("archive", oid, requests.delete(f"{B}/api/orders/{oid}", headers=H).status_code)
    for pid in CREATED_PROF:
        print("del prof", pid, requests.delete(f"{B}/api/proformas/{pid}", headers=H).status_code)
