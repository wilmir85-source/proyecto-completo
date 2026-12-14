# Iteration 13: Molds catalogue redesign API tests (molds CRUD, next-number, duplicate, use, 409, library delete)
import os
import re
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")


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
def created(admin):
    ids = {"molds": [], "libs": [], "orders": []}
    yield ids
    for m in ids["molds"]:
        admin.delete(f"{BASE_URL}/api/molds/{m}")
    for l in ids["libs"]:
        admin.delete(f"{BASE_URL}/api/libraries/{l}")
    for o in ids["orders"]:
        admin.delete(f"{BASE_URL}/api/orders/{o}")


class TestMolds:
    def test_list_and_no_objectid(self, admin):
        r = admin.get(f"{BASE_URL}/api/molds")
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list) and len(data) >= 1
        assert all("_id" not in m for m in data)

    def test_requires_auth(self):
        assert requests.get(f"{BASE_URL}/api/molds").status_code in (401, 403)

    def test_next_number_format(self, admin):
        r = admin.get(f"{BASE_URL}/api/molds/next-number")
        assert r.status_code == 200
        assert re.match(r"^MJ-M-\d{3,}$", r.json()["numero"])

    def test_create_get_update(self, admin, created):
        lib = admin.post(f"{BASE_URL}/api/libraries", json={"nombre": "TEST_lib_api"}).json()
        created["libs"].append(lib["id"])
        nxt = admin.get(f"{BASE_URL}/api/molds/next-number").json()["numero"]
        r = admin.post(f"{BASE_URL}/api/molds", json={"nombre": "TEST_api mold", "categoria": "Anillo", "libreria_id": lib["id"],
                                                       "tags": ["TEST_tag"], "metal": "Oro 18k", "peso": 4.5})
        assert r.status_code == 200, r.text
        m = r.json()
        created["molds"].append(m["id"])
        assert m["numero"] == nxt and m["veces_usado"] == 0 and m["estado"] == "Activo"
        g = admin.get(f"{BASE_URL}/api/molds/{m['id']}").json()
        assert g["nombre"] == "TEST_api mold" and g["peso"] == 4.5
        # duplicate number same collection -> 409
        d = admin.post(f"{BASE_URL}/api/molds", json={"numero": m["numero"], "nombre": "TEST_dup", "libreria_id": lib["id"]})
        assert d.status_code == 409
        # same number in other collection is allowed
        o = admin.post(f"{BASE_URL}/api/molds", json={"numero": m["numero"], "nombre": "TEST_other", "libreria_id": None})
        assert o.status_code == 200
        created["molds"].append(o.json()["id"])
        # update
        u = admin.put(f"{BASE_URL}/api/molds/{m['id']}", json={"nombre": "TEST_api edited", "favorito": True, "subcategoria": "Matrimonio", "tags": ["a", "b"]})
        assert u.status_code == 200 and u.json()["nombre"] == "TEST_api edited"
        g = admin.get(f"{BASE_URL}/api/molds/{m['id']}").json()
        assert g["favorito"] is True and g["tags"] == ["a", "b"] and g["subcategoria"] == "Matrimonio"
        # PUT numero conflict -> 409 (other mold in null lib has same numero, move mold to null lib)
        c = admin.put(f"{BASE_URL}/api/molds/{m['id']}", json={"libreria_id": None, "numero": m["numero"]})
        assert c.status_code == 409
        # empty numero -> 400
        assert admin.put(f"{BASE_URL}/api/molds/{m['id']}", json={"numero": "  "}).status_code == 400
        created["mold"] = m["id"]
        created["lib"] = lib["id"]

    def test_get_404(self, admin):
        assert admin.get(f"{BASE_URL}/api/molds/nonexistent-xyz").status_code == 404

    def test_duplicate(self, admin, created):
        r = admin.post(f"{BASE_URL}/api/molds/{created['mold']}/duplicate")
        assert r.status_code == 200
        d = r.json()
        created["molds"].append(d["id"])
        assert d["id"] != created["mold"] and d["numero"].startswith("MJ-M-")
        assert d["nombre"].endswith("(copia)") and d["veces_usado"] == 0 and d["favorito"] is False
        assert admin.get(f"{BASE_URL}/api/molds/{d['id']}").status_code == 200

    def test_use_once_per_order(self, admin, created):
        payload = {"cliente": "TEST_client mold", "descripcion": "TEST_order mold use"}
        r = admin.post(f"{BASE_URL}/api/orders", json=payload)
        assert r.status_code in (200, 201), r.text
        oid = r.json()["id"]
        created["orders"].append(oid)
        mid = created["mold"]
        u1 = admin.post(f"{BASE_URL}/api/molds/{mid}/use", json={"order_id": oid}).json()
        u2 = admin.post(f"{BASE_URL}/api/molds/{mid}/use", json={"order_id": oid}).json()
        assert u1["counted"] is True and u2["counted"] is False
        g = admin.get(f"{BASE_URL}/api/molds/{mid}").json()
        assert g["veces_usado"] == 1 and g.get("ultimo_uso")
        o = next(x for x in admin.get(f"{BASE_URL}/api/orders").json() if x["id"] == oid)
        assert o.get("molde_id") == mid
        assert admin.post(f"{BASE_URL}/api/molds/{mid}/use", json={"order_id": "nope"}).status_code == 404
        assert admin.post(f"{BASE_URL}/api/molds/nope/use", json={"order_id": oid}).status_code == 404

    def test_improve_description_503(self, admin):
        r = admin.post(f"{BASE_URL}/api/molds/improve-description", json={"texto": "anillo", "nombre": "x"})
        assert r.status_code in (200, 503)
        assert admin.post(f"{BASE_URL}/api/molds/improve-description", json={"texto": " "}).status_code == 400

    def test_delete_library_keeps_molds(self, admin, created):
        mid, lib = created["mold"], created["lib"]
        assert admin.delete(f"{BASE_URL}/api/libraries/{lib}").status_code == 200
        created["libs"].remove(lib)
        g = admin.get(f"{BASE_URL}/api/molds/{mid}")
        assert g.status_code == 200 and g.json()["libreria_id"] is None

    def test_delete_mold(self, admin):
        m = admin.post(f"{BASE_URL}/api/molds", json={"nombre": "TEST_del"}).json()
        assert admin.delete(f"{BASE_URL}/api/molds/{m['id']}").status_code == 200
        assert admin.get(f"{BASE_URL}/api/molds/{m['id']}").status_code == 404

    def test_trabajador_access(self):
        s = login("maria@joyeria.com", "maria123")
        r = s.get(f"{BASE_URL}/api/molds")
        print("trabajador GET /api/molds status:", r.status_code)
