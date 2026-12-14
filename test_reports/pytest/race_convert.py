# Race: concurrent convert calls on the same proforma
import requests, concurrent.futures as cf
B = "http://localhost:8002"
t = requests.post(f"{B}/api/auth/login", json={"email": "admin@joyeria.com", "password": "joyeria123"}).json()["token"]
H = {"Authorization": f"Bearer {t}"}
p = requests.post(f"{B}/api/proformas", headers=H, json={"cliente": {"nombre": "TEST_Race", "telefono": "", "direccion": ""},
    "items": [{"nombre": "TEST_R", "descripcion": "", "precio_q": 100, "tipo": "stock", "tiempo_entrega": "Inmediato"}],
    "descuento": {"tipo": "porcentaje", "valor": 0, "monto": 0}, "abono_pagado": 0, "vigencia_dias": 15}).json()
with cf.ThreadPoolExecutor(4) as ex:
    rs = list(ex.map(lambda _: requests.post(f"{B}/api/proformas/{p['id']}/convertir", headers=H), range(4)))
print(p["folio"], [(r.status_code, r.json()) for r in rs])
for r in rs:
    if r.status_code == 200:
        print("archive", requests.delete(f"{B}/api/orders/{r.json()['pedido_id']}", headers=H).status_code)
