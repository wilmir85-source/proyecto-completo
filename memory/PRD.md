# PRD — Mundo de Joyas (JARVIS IA)

## Descripción
App de gestión de pedidos para joyería: React + FastAPI + MongoDB. Workers procesan pedidos
en un flujo de etapas por tipo de trabajo.

## Stack
- Frontend: React CRA/CRACO, Tailwind, shadcn/ui, ThemeContext (manual + auto)
- Backend: FastAPI (backend/server.py + routes_*.py)
- DB: MongoDB via MONGO_URL / DB_NAME
- Notifications: Web Push (VAPID), Emergent email (Resend)
- PDF: reportlab (routes_pdf.py)
- Crons: .emergent/crons.yml (overdue 8AM, pausas cada hora, semanal lunes 8AM)

## Reglas sagradas (nunca violar)
1. Botón maestro "Cerrar orden y entregar al cliente" siempre visible para admin/ventas
2. Rutas de Importación intactas (Comprada USA → Bodega → Vuelo → Aduana → Taller → Entregado)
3. No borrar: fotos, notas, PDF, historial, pagos, ArrivalNotice, ImportTimeline, StageTimes, ReceiptGenerator
4. No cambiar colores/tipografía
5. No romper App.js

## WORK_ROUTES (backend/core.py — única fuente de verdad)
- diseno_3d_stl, diseno_3d_solo_cera, diseno_3d_molde_cera, diseno_3d_resina_casteable
- diseno_3d_resina_estandar, diseno_3d_personalizado, ceras, reparacion
- importacion, vulcanizado, grabado_laser, fabricacion
GRABADO_TYPES = ceras, vulcanizado, diseno_3d_solo_cera, diseno_3d_molde_cera, diseno_3d_personalizado

## Archivos clave
- `backend/core.py` — WORK_ROUTES, STAGES, ORDER_TYPES (incluye "Diseño")
- `backend/routes_orders.py` — CRUD pedidos, advance_order, migrate_work_types
- `backend/routes_auth.py` — auth JWT, seed_admin, forgot/reset password, POST /users/{id}/reset-password
- `backend/routes_pdf.py` — generación PDF con alerta roja si requiere_grabado
- `backend/routes_cron.py` — crons + GET/POST /api/reminders + log_reminder_sent()
- `backend/routes_notifications.py` — push web, inbox
- `frontend/src/context/ThemeContext.jsx` — toggle manual con localStorage + auto time-based
- `frontend/src/pages/Dashboard.jsx` — Spotify-style sections: En Proceso, widget reminder
- `frontend/src/pages/Recordatorios.jsx` — historial de recordatorios, envío manual
- `frontend/src/components/NewOrderDialog.jsx` — crear pedido, subtipo 3D, grabado UI, fabricacion
- `frontend/src/components/OrderWork.jsx` — panel trabajador, ceras notes banner, grabado edit
- `frontend/src/components/WorkActions.jsx` — botones etapa: avanzar, pausar, repetir
- `frontend/src/components/OrderDetail.jsx` — detalle, alerta roja grabado, botón maestro
- `frontend/src/pages/Equipo.jsx` — reset password button + modal temp password
- `frontend/src/pages/Tablero.jsx` — kanban dinámico, ocultar vacías (desktop + mobile)
- `frontend/src/lib/workRoutes.js` — useWorkRoutes(), GROUP_3D
- `frontend/src/lib/stages.js` — STAGES, STAGE_STYLES, ORDER_TYPES
- `frontend/src/lib/nav.js` — ítem Recordatorios (admin/ventas)

## Implementado (Diciembre 2026)

### PARTE 1 — Log de Recordatorios
- Backend: log_reminder_sent() en routes_cron.py, collection reminder_logs
- GET /api/reminders — historial (admin/ventas)
- POST /api/reminders/send — disparo manual + log
- run_overdue_summary(triggered_by) y run_pause_reminders() registran envíos
- Recordatorios.jsx: página completa con expand/collapse por registro
- Widget en Dashboard: "Último recordatorio · X pedidos · Próximo: 8:00 AM"

### PARTE 2 — UI/UX
- ThemeContext: toggle manual funcional (localStorage), auto time-based como fallback
- Dashboard: sección "En Proceso Ahora" (Spotify-style scroll horizontal), reminder widget
- index.css: .card-hover, .btn-press, .animate-zoom-in, .nav-active-dot
- Tablero: columnas dinámicas, chips solo etapas con pedidos

### PARTE 4 — Permisos y botones de avance (Diciembre 2026)
- Botón maestro "🔒 Cerrar orden y entregar al cliente":
  - Admin/ventas lo ven en TODAS las etapas (no solo Terminado)
  - Backend: removida restricción Terminado→Entregado para staff; solo permanece el check de rol
  - Frontend: condición cambiada de `staff && isTerminado` a `staff && !isEntregado`
- Botones de avance WorkActions con labels específicos por paso:
  - STEP_LABEL mapping: Impresión→"✅ Iniciar impresión 3D", Casting→"🔥 Enviar a Casting", Terminado→"✅ Listo — Entregar a Admin/Ventas", etc.
  - Import: "🛒 Comprada en USA", "✈️ En Vuelo a Guatemala", etc.
- Trabajadores ya no ven dropdown de etapa en OrderWork (solo display readonly)
  - Staff sí ve el dropdown para cambio manual
- Trabajadores NO ven "Cerrar orden", "Cancelar/Eliminar" (solo admin/ventas)
- notify_order ya cubre: staff (siempre), siguiente depto, trabajador asignado
- Dashboard completamente renovado:
  - Stats cards = BOTONES FILTRO (no links), activan filtro en lista de abajo
  - "FILTRANDO" badge + "Ver todos ×" para limpiar filtro
  - Lista "Pedidos en proceso" muestra todos los pedidos activos filtrable
  - Cada fila: folio dorado, punto grabado rojo, cliente, descripción, badge etapa, estado vencimiento
  - Sorted: atrasados primero → por_vencer → al_día → sin_fecha
  - Secciones admin-only (AttentionList, StuckBoard, DashboardCharts) solo para admin/ventas
- OrderDetail mejorado:
  - Teléfono y correo visibles prominentemente ANTES del grid (con íconos Phone/Mail)
  - Bloque "Notas del pedido" con fondo amber y borde izquierdo, antes de ClientSpecs
  - ClientSpecs.jsx: prop suppressFreeNotes=true evita duplicar notas libres
  - SPEC_FIELDS sin correo (ya en contact row)
- NewOrderDialog FIX 2:
  - tipo fallback: si type?.categoria null y tipo_trabajo="importacion", usa "Importación de máquinas"

### Tipos de trabajo y grabado
- 12 tipos en WORK_ROUTES incluyendo "fabricacion" (molde existente)
- Alerta roja grabado en OrderDetail, PDF, NewOrderDialog
- Notas en grande para Ceras e Inyección + fabricacion
- Botones Pausar/Repetir en WorkActions

### Auth y equipo
- Equipo: "Resetear contraseña" → temp password 8 chars → modal
- POST /api/users/{id}/reset-password (admin only)
- Login: "¿Olvidaste tu contraseña?" → RecuperarPassword.jsx

### Migración
- migrate_work_types() en routes_orders.py, corrida al startup

## Pendiente / Backlog
- Email de recuperación (recipient admin no configurado)
- password_temporal: forzar cambio en próximo login
- Push notifications: renovar suscripción expirada (410 Gone normal)
- Merge fix-notas-v2 → main

## 2026-12 · Ajustes UI móvil (solo frontend)
- Fuente Plus Jakarta Sans + tabular-nums; badges/etiquetas más grandes y legibles; fechas en una sola línea (fmtDate 24h).
- Dashboard: bloque "Importaciones (USA → GT)" por paso real; "Por etapa" sin "Importación de máquinas"; filtros compartidos en stages.js (filterOrders/isOpen/displayStage).
- AttentionList apilada (nombre completo + fecha compacta; badges con wrap). OrderDetail: "Ruta de estaciones" con paso actual. Tablero: filtros unificados y "Ocultar vacías" respetado.

## 2026-12 · Tarjetas como enlaces + accesos directos (frontend)
- Dashboard: tarjetas navegan a /pedidos?filter=activos|atrasados|por_vencer|mine y /tareas; sin "FILTRANDO".
- Nuevo QuickLinks (Principal, Importaciones, etapas de WORK_ROUTES → /pedidos?stage=…). Tablero acepta filter=mine|activos y fuerza la etapa pedida aunque esté vacía.
