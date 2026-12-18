# PRD — Mundo de Joyas (JARVIS IA)

## Descripción
App de gestión de pedidos para joyería: React + FastAPI + MongoDB. Workers procesan pedidos
en un flujo de etapas por tipo de trabajo.

## Stack
- Frontend: React CRA/CRACO, Tailwind, shadcn/ui
- Backend: FastAPI (backend/server.py + routes_*.py)
- DB: MongoDB via MONGO_URL / DB_NAME
- Notifications: Web Push (VAPID), Emergent email (Resend)
- PDF: reportlab (routes_pdf.py)
- Crons: .emergent/crons.yml

## Reglas sagradas (nunca violar)
1. Botón maestro "Cerrar orden y entregar al cliente" siempre visible para admin/ventas
2. Rutas de Importación intactas (Comprada USA → Bodega → Vuelo → Aduana → Taller → Entregado)
3. No borrar: fotos, notas, PDF, historial, pagos, ArrivalNotice, ImportTimeline, StageTimes, ReceiptGenerator
4. No cambiar colores/tipografía
5. No romper App.js

## WORK_ROUTES (backend/core.py — única fuente de verdad)
```python
WORK_ROUTES = {
  "diseno_3d_stl": ("Archivo STL", ["Ventas","Diseño 3D","STL Terminado","Entregado"]),
  "diseno_3d_solo_cera": ("Diseño 3D solo cera", [..., "Vulcanizado","Ceras e Inyección","Terminado","Entregado"]),
  "diseno_3d_molde_cera": ("Diseño 3D molde con cera", [..., "Vulcanizado","Ceras e Inyección","Terminado","Entregado"]),
  "diseno_3d_resina_casteable": ("Resina casteable", ["Ventas","Diseño 3D","Impresión","Impreso","Terminado","Entregado"]),
  "diseno_3d_resina_estandar": ("Resina estándar", [...]),
  "diseno_3d_personalizado": ("Personalizado", [...,"Casting","Limado y Terminado","Terminado","Entregado"]),
  "ceras": ("Ceras", ["Ventas","Ceras e Inyección","Terminado","Entregado"]),
  "reparacion": ("Reparación", ["Ventas","Reparación","Terminado","Entregado"]),
  "importacion": ("Importación máquinas", ["Ventas","Comprada (USA)","En Bodega USA","En Vuelo a GT","En Aduana (GT)","Lista en Taller","Entregado"]),
  "vulcanizado": ("Vulcanizado", ["Ventas","Vulcanizado","Ceras e Inyección","Terminado","Entregado"]),
  "grabado_laser": ("Grabado láser", ["Ventas","Grabado Láser","Terminado","Entregado"]),
}
GRABADO_TYPES = {"ceras","vulcanizado","diseno_3d_solo_cera","diseno_3d_molde_cera","diseno_3d_personalizado"}
```

## Archivos clave
- `backend/core.py` — WORK_ROUTES, STAGES, ORDER_TYPES, utilidades globales
- `backend/routes_orders.py` — CRUD pedidos, advance_order, migrate_work_types
- `backend/routes_auth.py` — auth JWT, seed_admin, forgot/reset password, admin reset temp password
- `backend/routes_pdf.py` — generación PDF con alerta roja si requiere_grabado
- `backend/routes_notifications.py` — push web, inbox
- `backend/routes_cron.py` — overdue summaries
- `frontend/src/components/NewOrderDialog.jsx` — crear pedido, subtipo 3D, grabado UI
- `frontend/src/components/OrderWork.jsx` — panel trabajador, StaffFields, Ceras notes banner, grabado edit
- `frontend/src/components/WorkActions.jsx` — botones etapa: avanzar, pausar, repetir
- `frontend/src/components/OrderDetail.jsx` — detalle, alerta roja grabado, botón maestro cerrar
- `frontend/src/pages/Equipo.jsx` — admin reset password button + modal temp password
- `frontend/src/pages/Tablero.jsx` — kanban dinámico, ocultar vacías (desktop + mobile)
- `frontend/src/lib/workRoutes.js` — useWorkRoutes(), GROUP_3D
- `frontend/src/lib/stages.js` — STAGES, STAGE_STYLES, ORDER_TYPES

## Implementado (Diciembre 2026)

### PARTE 1 — Mapa de rutas (backend/core.py) ✅
- WORK_ROUTES con 11 tipos de trabajo
- ORDER_TYPES incluye "Diseño" (fix para diseno_3d_resina_*)

### PARTE 2 — Dropdowns dependientes del tipo ✅
- NewOrderDialog: grupo → subtipo 3D → tipo_trabajo final
- OrderWork: dropdown etapa dinámico desde order.ruta
- Tablero: columnas dinámicas, ocultar vacías aplica a desktop y mobile
- Chips de navegación: solo etapas con pedidos

### PARTE 3 — Alerta roja grabado láser ✅
- NewOrderDialog: checkbox "Requiere grabado láser" + textarea notas_grabado (condicional)
- OrderDetail: alerta roja (ya existía desde sesión anterior)
- PDF (routes_pdf.py): bloque rojo prominente si requiere_grabado=true

### PARTE 4 — Notas visibles en Ceras ✅
- OrderWork: banner dorado al inicio del panel cuando stage="Ceras e Inyección"

### PARTE 5 — Botones Casting / Limado ✅
- WorkActions.jsx: Pausar (abre modal motivo) y Repetir (regresa etapa anterior) existen para todas las etapas
- Banner amarillo "DETENIDO" si order.pausa existe

### PARTE 6 — Reset contraseña ✅
- Login: "¿Olvidaste tu contraseña?" → RecuperarPassword.jsx
- Backend: POST /auth/forgot-password, POST /auth/reset-password
- Equipo: botón "Resetear contraseña" por usuario → genera 8 chars aleatorios → muestra en modal
- Backend: POST /api/users/{id}/reset-password (admin only)

### PARTE 7 — Migración pedidos viejos ✅
- migrate_work_types() en routes_orders.py, llamado en startup via server.py
- Legacy: stl→diseno_3d_stl, molde→diseno_3d_molde_cera, etc.
- Fallback: pedidos sin ruta muestran "Progreso manual"

## Pendiente / Backlog
- Verificar entrega real de email de recuperación (recipient admin no configurado)
- Validar que `password_temporal: True` dispare cambio obligatorio en próximo login
- Push notifications: suscripción de browser expirada (410 Gone) = comportamiento esperado
- Producción: branch fix-notas-v2 → merge a main
