# Iteration 12: time-per-stage (tiempo_etapas/dias_en_etapa) + order event notifications (inbox)
import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
CREDS = {"admin": ("admin@joyeria.com", "joyeria123"), "ventas": ("ventas@joyeria.com", "ventas123"),
         "maria": ("maria@joyeria.com", "maria123")}


def login(email, pw):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": pw})
    assert r.status_code == 200, r.text
    d = r.json()
    return {"Authorization": f"Bearer {d['token']}"}, d["user"]


@pytest.fixture(scope="module")
def S():
    s = {}
    for k, (e, p) in CREDS.items():
        s[k] = login(e, p)
    # TEST_ worker in Diseño 3D department (to verify destination-dept recipients)
    email = f"test_dis_{uuid.uuid4().hex[:6]}@example.com"
    r = requests.post(f"{API}/auth/register", json={"email": email, "password": "test1234", "name": "TEST_Disenador",
                                                     "departamento": "Diseño 3D"})
    assert r.status_code == 200, r.text
    s["dis"] = ({"Authorization": f"Bearer {r.json()['token']}"}, r.json()["user"])
    s["orders"] = []
    yield s
    for oid in s["orders"]:
        requests.delete(f"{API}/orders/{oid}", headers=s["admin"][0])
    requests.patch(f"{API}/users/{s['dis'][1]['id']}", json={"activo": False}, headers=s["admin"][0])


def inbox(S, who):
    r = requests.get(f"{API}/notifications/inbox", headers=S[who][0])
    assert r.status_code == 200, r.text
    return r.json()


def items_for(S, who, oid, tipo=None):
    d = inbox(S, who)
    return [i for i in d["items"] if i.get("ref_id") == oid and (tipo is None or i["tipo"] == tipo)]


def wait():
    time.sleep(2)


def create(S, **kw):
    payload = {"cliente": f"TEST_Cliente_{uuid.uuid4().hex[:5]}", "descripcion": "TEST anillo", "tipo_trabajo": "fundicion",
               "asignado_a": S["maria"][1]["id"], **kw}
    r = requests.post(f"{API}/orders", json=payload, headers=S["admin"][0])
    assert r.status_code == 200, r.text
    o = r.json()
    S["orders"].append(o["id"])
    return o


def test_inbox_shape(S):
    d = inbox(S, "admin")
    assert "items" in d and "no_leidas" in d
    assert isinstance(d["items"], list)


def test_create_notifies_ventas_not_admin(S):
    o = create(S)
    wait()
    v = items_for(S, "ventas", o["id"], "creado")
    assert len(v) == 1
    n = v[0]
    assert n["mensaje"] == f"🆕 Nuevo pedido creado: {o['folio']} - {o['cliente']}"
    assert n["url"] == f"/pedidos?pedido={o['id']}"
    assert n["leida"] is False and n["titulo"]
    assert items_for(S, "admin", o["id"]) == []
    assert items_for(S, "maria", o["id"], "creado") == []
    assert isinstance(o["tiempo_etapas"], list)
    assert o["tiempo_etapas"][0]["etapa"] == "Ventas" and o["tiempo_etapas"][0]["actual"] is True


def test_avanzar_and_stage_times(S):
    o = create(S)
    r = requests.post(f"{API}/orders/{o['id']}/avanzar", json={}, headers=S["admin"][0])
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["stage"] == "Diseño 3D"
    te = {t["etapa"]: t for t in d["tiempo_etapas"]}
    assert "Ventas" in te and te["Ventas"]["actual"] is False
    assert te["Diseño 3D"]["actual"] is True
    assert d["dias_en_etapa"] == te["Diseño 3D"]["dias"]
    wait()
    for who in ("ventas", "maria", "dis"):
        av = items_for(S, who, o["id"], "avance")
        assert len(av) == 1, who
        assert av[0]["mensaje"] == f"📌 {o['folio']} avanzó a Diseño 3D: {o['cliente']}"
    assert items_for(S, "admin", o["id"]) == []
    # GET /orders also contains fields
    lst = requests.get(f"{API}/orders", headers=S["admin"][0]).json()
    me = next(x for x in lst if x["id"] == o["id"])
    assert "tiempo_etapas" in me and "dias_en_etapa" in me
    S["adv"] = o


def test_pausar_reanudar_by_maria(S):
    o = S["adv"]
    r = requests.post(f"{API}/orders/{o['id']}/pausar", json={"motivo": "TEST falta material"}, headers=S["maria"][0])
    assert r.status_code == 200, r.text
    wait()
    for who in ("admin", "ventas"):
        p = items_for(S, who, o["id"], "pausa")
        assert len(p) == 1, who
        assert p[0]["mensaje"].startswith(f"⏸️ {o['folio']} pausado en Diseño 3D: TEST falta material")
    assert items_for(S, "maria", o["id"], "pausa") == []
    r = requests.post(f"{API}/orders/{o['id']}/reanudar", headers=S["maria"][0])
    assert r.status_code == 200, r.text
    wait()
    for who in ("admin", "ventas"):
        p = items_for(S, who, o["id"], "reanudado")
        assert len(p) == 1 and p[0]["mensaje"] == f"▶️ {o['folio']} reanudado en Diseño 3D"
    assert items_for(S, "maria", o["id"], "reanudado") == []


def test_regresar(S):
    o = S["adv"]
    r = requests.post(f"{API}/orders/{o['id']}/avanzar", json={}, headers=S["admin"][0])
    assert r.status_code == 200 and r.json()["stage"] == "Casting"
    r = requests.post(f"{API}/orders/{o['id']}/regresar", json={"motivo": "TEST pieza mal", "destino": "Diseño 3D"},
                      headers=S["maria"][0])
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["stage"] == "Diseño 3D"
    te = {t["etapa"]: t for t in d["tiempo_etapas"]}
    assert "Casting" in te and te["Diseño 3D"]["actual"] is True and te["Casting"]["actual"] is False
    wait()
    for who in ("admin", "ventas", "dis"):
        g = items_for(S, who, o["id"], "regreso")
        assert len(g) == 1, who
        assert g[0]["mensaje"] == f"🔄 {o['folio']} regresó a Diseño 3D: TEST pieza mal"
    assert items_for(S, "maria", o["id"], "regreso") == []


def test_entregado_and_cancel(S):
    o = create(S, tipo_trabajo="stl")
    h = S["admin"][0]
    for _ in range(2):
        r = requests.post(f"{API}/orders/{o['id']}/avanzar", json={}, headers=h)
        assert r.status_code == 200, r.text
    assert r.json()["stage"] == "Terminado"
    r = requests.patch(f"{API}/orders/{o['id']}", json={"stage": "Entregado"}, headers=h)
    assert r.status_code == 200, r.text
    d = r.json()
    assert all(t["actual"] is False for t in d["tiempo_etapas"])
    assert d["dias_en_etapa"] is None
    wait()
    e = items_for(S, "ventas", o["id"], "entregado")
    assert len(e) == 1 and e[0]["mensaje"] == f"✅ {o['folio']} entregado al cliente: {o['cliente']}"
    assert items_for(S, "admin", o["id"]) == []
    r = requests.delete(f"{API}/orders/{o['id']}", headers=h)
    assert r.status_code == 200
    S["orders"].remove(o["id"])
    wait()
    c = items_for(S, "ventas", o["id"], "cancelado")
    assert len(c) == 1 and c[0]["mensaje"] == f"🗑️ {o['folio']} cancelado: {o['cliente']}"


def test_mark_read(S):
    d = inbox(S, "ventas")
    unread_items = [i for i in d["items"] if not i["leida"]]
    assert unread_items
    nid = unread_items[0]["id"]
    r = requests.post(f"{API}/notifications/inbox/{nid}/read", headers=S["ventas"][0])
    assert r.status_code == 200
    d2 = inbox(S, "ventas")
    assert next(i for i in d2["items"] if i["id"] == nid)["leida"] is True
    assert d2["no_leidas"] == d["no_leidas"] - 1


def test_inbox_limit_50(S):
    o = create(S, tipo_trabajo=None, stage="Ventas")
    stages = ["Diseño 3D", "Casting"]
    for i in range(28):
        r = requests.patch(f"{API}/orders/{o['id']}", json={"stage": stages[i % 2]}, headers=S["admin"][0])
        assert r.status_code == 200, r.text
    time.sleep(4)
    d = inbox(S, "ventas")
    assert len(d["items"]) <= 50
    assert d["no_leidas"] <= 50
    from pymongo import MongoClient
    c = MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
    n = c["joyeria_preview"].inbox.count_documents({"user_id": S["ventas"][1]["id"]})
    assert n <= 50, n
