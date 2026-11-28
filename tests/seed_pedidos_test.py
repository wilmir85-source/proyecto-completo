# Seeds TEST_ orders for Pedidos mobile redesign testing; writes ids to /tmp/test_order_ids.json
import requests, json, sys, datetime as dt
B = "http://localhost:8001/api"
tok = requests.post(f"{B}/auth/login", json={"email": "admin@joyeria.com", "password": "joyeria123"}).json()["token"]
H = {"Authorization": f"Bearer {tok}"}
if len(sys.argv) > 1 and sys.argv[1] == "cleanup":
    ids = json.load(open("/tmp/test_order_ids.json"))
    for i in ids:
        r = requests.delete(f"{B}/orders/{i}", headers=H); print(i, r.status_code)
    sys.exit()
today = dt.date.today()
d = lambda n: (today + dt.timedelta(days=n)).isoformat()
specs = [
    ("TEST_V_future10", "Ventas", d(10)), ("TEST_V_past5", "Ventas", d(-5)), ("TEST_V_nodate", "Ventas", None),
    ("TEST_V_future2", "Ventas", d(2)), ("TEST_V_past1", "Ventas", d(-1)),
    ("TEST_C_future5", "Ceras", d(5)), ("TEST_C_past3", "Ceras", d(-3)),
    ("TEST_F_future1", "Fabricación", d(1)), ("TEST_F_future20", "Fabricación", d(20)),
    ("TEST_T_future3", "Terminado", d(3)),
]
ids = []
for c, s, f in specs:
    r = requests.post(f"{B}/orders", headers=H, json={"cliente": c, "descripcion": f"Anillo prueba {c}", "stage": s, "fecha_entrega": f, "precio": 100})
    print(c, r.status_code, r.json().get("id"), r.json().get("estado_entrega"))
    ids.append(r.json()["id"])
json.dump(ids, open("/tmp/test_order_ids.json", "w"))
