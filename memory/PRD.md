# Jarvis Joyería (Mundo de Joyas) – PRD
## Problem
Jewelry workshop management app (React + FastAPI + Mongo): orders Kanban, production, inventory, molds, clients, sales, Jarvis AI assistant.
## Roles
admin, ventas (staff: see money), trabajador (no money).
## Implemented
- Arc reactor HUD for Jarvis (SVG + canvas lightning, curved "MUNDO DE JOYAS"/"JOYERÍA 3D").
- 2026-06: Requisitions (Pedir material): POST/GET/PATCH /api/requisitions; notify only active admin/ventas (in-app inbox + web push). Bell in header with panel: /api/notifications/inbox, read, read-all. Tap opens /requisiciones/:id + marks read.
- Money hiding: core.hide_money() for workers on orders list/update/notes/production; frontend MoneyGate (lib/permissions.jsx) on order detail, card saldo, finish dialog, revenue chart, requisition cost.
- Accessibility redesign: 16px base (tailwind font scale bumped), zinc-400 min contrast, 44px+ buttons/inputs, modern cards, plain-language nav (lib/nav.js shared by sidebar + bottom nav, role filtered), arc-reactor Jarvis icon.
- Horizontal scroll: Kanban + Equipo + Ventas with touch-pan-x/y and visible styled scrollbar.
- Self-registration always creates 'trabajador' (admin promotes in Mi equipo).
- 2026-06 (v3 visual): Day/Night mode (ThemeContext, localStorage jarvis_theme, follows system first; Jarvis always dark), cream+gold day palette, Cormorant Garamond + Manrope fonts, thin lucide icons, floating glass sidebar (lg+) and pill bottom nav (<lg), gold-gradient buttons, glass cards, Moldes themed via CSS vars, theme-aware revenue chart, direct navigation (?pedido=id opens order, FAB ?nuevo opens new order). Day mode for older pages via theme-light.css mapping.
- 2026-06 (Pedidos mobile-first): <768px vertical list grouped by stage (sticky headers, 3px stage colour line, overdue-first sort, compact empty rows, scroll-synced gold dots + chips); >=768px kanban unchanged with gap-4 and a 10px gold scrollbar (.kanban-scrollbar). OrderCard text sizes only.
- 2026-06: OrderDetail fits phones (no horizontal overflow, wrapped buttons, opaque bg); mobile 'Ocultar vacías' toggle (localStorage pedidos_hide_empty) filters list/chips/dots; mobile card 64px photo thumbnail (+N, gem placeholder); OrderPhotos supports external url photos.
- 2026-06: Order detail close button sticky (always visible on phone); New order form: 'Tomar foto' (camera, capture=environment) + 'Elegir de galería', removable previews, uploads after creation via shared uploadOrderPhotos (OrderPhotos.jsx) to /orders/{id}/photos; toast shows folio.
- 2026-06: Brand mandala icon extracted from user logo (transparent): public/logo.svg (embedded PNG), logo.png, favicon/apple/icon-192/512 PNGs; manifest updated (theme #c5a572); BrandMark, Login, Register, Seguimiento use /logo.svg; PDF header uses backend/assets/mandala.png.
- 2026-06 (Rutas de trabajo): tipo_trabajo (stl/molde/ceras/fundicion/serie/reparacion/grabado/importacion) → fixed route (core.WORK_ROUTES, mirrored in lib/stages.js WORK_TYPES). Stage forced Ventas, [RUTA: ...] note, paso field, automatic progress, resin tag (standard/castable), import substeps inside 'Importación de máquinas' column ('Lista en Taller'=Terminado). Endpoints POST /orders/{id}/avanzar|pausar|reanudar|regresar. PATCH rejects backward/outside-route moves (400), Entregado only from Terminado and staff only. New optional fields: correo_cliente, cantidad_piedras, medida_talla, grabado, metodo_pago_anticipo, import_status; anticipo→abono. UI: new NewOrderDialog with live route preview, WorkActions panel (Listo/Pausar/Reanudar/Regresar with suggested destination), RouteChain, ResinTag, specs section, legacy orders keep manual slider. PDF has route + specs.
- 2026-06: Order event notifications (backend/order_events.py): push + bell inbox for creado/avance/pausa/reanudado/regreso/entregado/cancelado; recipients admin+ventas (+receiving dept/assigned for avance, dest dept for regreso), actor excluded, inbox trimmed to 50/user. Bell grouped by day with emoji + relative time. Time per stage: core.stage_times from history → tiempo_etapas/dias_en_etapa; StageTimes in detail, '⏱ N d' on cards, Dashboard 'Dónde se atoran' board.
- 2026-06: Platform crons (.emergent/crons.yml): hourly pause reminders (>24h paused, once per 24h, admin+ventas) → /api/cron/pause-reminders; weekly report Mondays 8am America/Guatemala to admin only → /api/cron/weekly-report. Bearer WEBHOOK_CRON_SECRET, idempotent via db.cron_runs.
## Backlog
- P1: Jarvis-created orders do not set tipo_trabajo (legacy flow).
- P1: Notify requester when requisition status changes; delete requisition.
- P2: Duplicate TERMINADO badges in detail.
- P2: Exclude archived orders from active stats; dark-themed date picker.

## 2026-11-30 — Moldes: catálogo de lujo
- New: lib/molds.js, MoldeSidebar, MoldeCard, MoldeForm, MoldeDetail, NewMoldeDialog, ScanCollectionDialog, MoldPicker, OrderMoldCard; pages/Moldes.jsx rewritten (OCR scan/review/save flow kept; /molds/scan untouched).
- Backend routes_molds.py: optional fields (nombre, descripcion, categoria, subcategoria, metal, talla, peso, tipo_piedra, cantidad_piedras, tags, estado, favorito, fotos, veces_usado, ultimo_uso); GET /molds, /molds/next-number (MJ-M-XXX), /molds/{id}, duplicate, improve-description (Groq), /molds/{id}/use (sets order.molde_id + counter). Duplicate numero check per collection. Deleting a collection now keeps its molds (libreria_id=null).
- Orders: NewOrderDialog +MoldPicker (5 lines), OrderDetail +OrderMoldCard (2 lines). routes_orders.py untouched. Global order FAB hidden on /moldes.
- Preview DB has sample libraries/molds tagged seed:"sample" plus TEST_ molds.
- Pending: testing_agent run; verify OCR + Mejorar con IA in production (no AI keys in preview).

## 2026-11-30 — Catálogo público para clientes
- Backend routes_catalog.py: GET /api/public/catalog[?coleccion=] (no auth, only mostrar_en_catalogo + Activo, hides numero/tags/specs), POST /api/solicitudes-catalogo (public, honeypot, 3/hour/IP, push+bell to admin/ventas), GET/PATCH /api/solicitudes-catalogo (admin/ventas; Nueva/Atendida/Descartada). WhatsApp = env WHATSAPP_NUMBER or Mi negocio codigo_pais+telefono.
- routes_molds.py: mostrar_en_catalogo field; only admin/ventas can change; non-Activo molds blocked/auto-unpublished.
- Frontend: /catalogo (CatalogoPublico, forced dark, right-click/drag protection), components/catalog/{PublicMoldModal,QuoteForm}.jsx, /solicitudes page + nav item, toggle in MoldeForm, sidebar public counter + share links (general and per collection), "Público" badge on cards.
- Preview: 4 sample molds published, Mi negocio phone set to 502 55512345, TEST_Cliente requests.
- Pending: testing_agent run; confirmation email to client not implemented.

## 2026-12-02 — Proformas de Importación
- New: backend/routes_proformas.py (POST/GET list/GET id + GET /siguiente; PROF-YYYY-NNN via db.counters; totals computed server-side; admin/ventas), frontend/src/pages/ProformaImportacion.jsx, frontend/src/lib/proformaPdf.js (jspdf + autotable, logo.svg→PNG).
- One-line registrations: server.py router, App.js route /proformas, nav.js "Proformas".
- PDF saves proforma first (once per unchanged form). Pending: list/reopen past proformas UI.

## 2026-12-14 — 3 urgent fixes (tested iteration_13 + fixes)
- Client specs: ClientSpecs.jsx (fixed #FFF9E6 box, red border, parsed "Clave: valor" notes, free notes, RUTA) at top of OrderDetail; lib/orderNotes.js strips [RUTA:] tag; OrderCard notes summary 14px+; work-order PDF yellow specs box on page 1 (routes_pdf.client_specs_box).
- Proformas: ProformaPDF.jsx (Descargar PDF via blob + iOS fallback, Enviar por WhatsApp via navigator.share files / wa.me fallback), lib/pdfShare.js, vigencia_dias/fecha_vigencia, draft in localStorage "proforma_borrador" (includes saved doc → no duplicates), SavedProformas list. html2canvas not installed (jsPDF already present).
- Receipts: routes_receipts.py (REC-NNNN via counters, entrega only if stage Entregado, cancelacion only if is_archived, signature PNG dataURL ≤400KB stored in Mongo), ReceiptGenerator.jsx + SignaturePad.jsx + lib/receiptPdf.js, /recibos page + nav. Global FAB hidden on /moldes, /proformas, /recibos.
- Known: /historial shows only archived (cancelled) orders despite label "Pedidos entregados"; delivered orders are in the board's Entregado column.

## 2026-12-14 — GitHub: PR #9 (fix-final-v3 → main)
- Repo wilmir85-source/proyecto-completo (main 2fbe84d) differs from /app workspace; fixes ported onto main in /root/repo (branch fix-final-v3, also local fix-notas-y-rutas-v2 not pushed).
- PR #9 open, mergeable clean, Vercel preview success. 19 files; html2canvas added to package.json (lock line only).
- Tested on local build (frontend :3005, backend :8002, DB mj_main_test) — iteration_14 all pass.

## 2026-12-14 — Repo fix-final-v3: 2nd commit e0b71a2 (local, not pushed yet)
- Proformas: decimal inputs (decimalInput), fmtQ "Q 10,000.00" on screen/PDF/saved list, discount rounded and capped.
- Work order PDF: header "Folio MJ-XXXX" + filename orden_MJ-XXXX_cliente.pdf.
- Receipts: after generating, dialog shows WhatsApp send; per-receipt WhatsApp in dialog list and /recibos; GET /receipts/{id} falls back to order phone.
- Tested iteration_15 (local build :3005/:8002) all pass + fixes.

## 2026-12-14 — Repo fix-final-v3: 3rd commit (local, not pushed)
- money() in lib/stages.js → "Q 10,000.00" everywhere; backend PDF/history/Jarvis strings "Q {x:,.2f}".
- POST /api/proformas/{id}/convertir: atomic claim (convirtiendo flag), creates order via op_create_order + op_add_abono(anticipo_50), links client by name or phone, proforma gets pedido_id/folio, estado Aceptada; UI locks converted proforma (banner + Nueva proforma).
- GET /api/clients/{cid}/documentos + ClientDocuments in ClientProfile (receipts download/WhatsApp, proformas open via /proformas?id=).
- Tested iterations 16–18 on local build. Known pre-existing: Cobros KPIs include archived orders (routes_misc all_orders).

## 2026-12-14 Recuperar contraseña
- Login: link "¿Olvidaste tu contraseña?" -> /recuperar. Código de 6 dígitos por correo (Emergent managed email, backend/emailer.py + email_guard.py), vence 15 min, 1 código/min, 5 intentos.
- API: POST /api/auth/forgot-password {email} (respuesta genérica), POST /api/auth/reset-password {email,code,password}.
- seed_admin ya no pisa la contraseña restablecida del admin salvo que cambie el secreto ADMIN_PASSWORD (admin_seed_hash).

## 2026-12-14 Notificaciones, importaciones, atrasos (rama fix-notas-v2, commit a7128a6)
- Campanita: inbox del servidor + caché localStorage por usuario (mj_inbox_cache_<uid>), toasts Sonner de avisos nuevos (poll 15s + mensaje del SW al llegar push), botón por aviso "Marcar como leída", folio y fecha/hora.
- Creación de pedido avisa al creador, staff, depto de la 1ª etapa de la ruta y asignado. Importaciones: "📦 Nueva importación…" y "📦 Importación MJ-XXXX avanzó a…" a admin/ventas + depto "Importación de máquinas".
- NewOrderDialog importación: proveedor, costo_estimado, fecha_llegada_estimada (info en OrderWork; costo oculto a trabajadores).
- check_overdue_orders(): al login (segundo plano) y POST /api/orders/overdue/check; 1 aviso/pedido/día (db.overdue_alerts) a asignado + depto de la etapa + admin/ventas. MisTrabajos: contador "Pedidos atrasados a mi cargo".
- core.STAGES incluye etapas de importación (el auto-push había borrado el commit 049c109; restaurado en a7128a6).
- Pendiente: push real del sistema requiere VAPID_PRIVATE_KEY/VAPID_PUBLIC_KEY en el servidor (no están en los secretos de esta app).

## 2026-12-14 Push real, Importaciones, resumen de atrasos (fix-notas-v2 cf57ad2)
- Push web: llaves VAPID generadas una vez y guardadas en db.settings{id:"vapid"} (env VAPID_* tiene prioridad). GET /api/notifications/vapid-public-key. lib/push.js syncPush(): se re-suscribe sola al abrir la app si ya hay permiso; botón en /iphone. Solo se envía a suscripciones con push_vapid actual. Arreglado: vapid_claims ya no se reutiliza mutado.
- Importaciones: ImportTimeline en el detalle del pedido + página /importaciones (admin/ventas o depto con "importa"), con llegada estimada y contadores.
- Cron overdue-summary 8:00 America/Guatemala -> POST /api/cron/overdue-summary: cada trabajador recibe solo sus atrasos; admin/ventas por departamento.
- iPhone: alertas solo con la app agregada a la pantalla de inicio (iOS 16.4+).

## 2026-12-14 Varios equipos, aviso de llegada, importación retrasada (fix-notas-v2 0fbb61d)
- users.push_devices (máx 10, por endpoint+vapid); push_subscription viejo se migra al suscribirse; envío paralelo a todos; 404/410 se eliminan.
- ArrivalNotice (staff) en detalle de importación en «Lista en Taller»: WhatsApp wa.me con mensaje listo; POST /api/orders/{id}/aviso-llegada guarda aviso_llegada_at + historial; guarda teléfono si se escribe. Badge «Falta avisar al cliente» en /importaciones.
- check_late_imports(): solo admin, 1 vez/día/pedido, al login, en /orders/overdue/check y en el cron de 8:00.

## 2026-12-15 Fix importaciones sin ruta (fix-notas-v2 e43b245)
- Pedidos tipo "Importación de máquinas" sin tipo_trabajo: cambiar import_status ahora mueve stage (Importación de máquinas / Terminado en Lista en Taller / Entregado) y progreso (17..100). Botón "Avanzar paquete a X" (btn-advance-import) en OrderWork; select muestra "Sin iniciar (en Ventas)" si no hay import_status.
- Nota: el botón "Avanzar paquete" que vio el usuario existe en la rama vieja fix-final-v3 (otro OrderWork); main/fix-notas-v2 usan el OrderWork actual.

## 2026-12-15 Reparación post-merge de main en fix-notas-v2 (b5fd2e0)
- La unión de main dejó OrderWork/OrderDetail/Moldes/NewOrderDialog con variables inexistentes y backend sin ORDER_TYPES / PDF roto; Vercel compilaba (DISABLE_ESLINT_PLUGIN) pero fallaba al usar. Reparado conservando lo nuevo de main: layout ancho 2 columnas, botones Terminado/Cerrar y entregar/Reabrir (nuevo POST /api/orders/{id}/reabrir)/Archivar, tema día/noche automático, nuevos tipos de pedido.
- Usuario pidió NO correr más pruebas automáticas (consumen créditos). Usar curl/lint ligero salvo que lo pida.
- Pendiente menor: en importaciones sin ruta conviven "Listo - Enviar a Terminado" y "Avanzar paquete"; botón Generar Recibo poco contrastado con precio 0.

## 2026-12-15 Un solo botón importaciones + aviso de versión nueva
- WorkActions oculta "Listo - Enviar a…" en importaciones sin ruta (queda "Avanzar paquete a…" de OrderWork); en importaciones con ruta el botón dice "📦 Avanzar paquete a…".
- UpdateBanner (Layout): compara main.js cargado con /asset-manifest.json cada 5 min y al volver a la app; botón "Hay una versión nueva, toca para actualizar" recarga. Solo funciona en builds (no en dev).

## 2026-12-18 Mapa de rutas fijo (fix-notas-v2 8b1906b)
- core.WORK_ROUTES = 11 códigos nuevos (6 diseno_3d_*, ceras, reparacion, importacion (sin cambios), vulcanizado, grabado_laser). LEGACY_ROUTES para pedidos viejos no migrables ("ruta manual"). WORK_CATEGORY, GRABADO_TYPES, STAGE_DEPTS (alias de departamentos: Ceras e Inyección<-Ceras/Inyección, Reparación<-Reparaciones, Limado y Terminado<-Fabricación, Impresión/Impreso<-Diseño 3D). "STL Terminado" = etapa Terminado.
- GET /api/work-routes (frontend lib/workRoutes.js lo cachea; sin listas a mano). GET /api/orders/{id} agregado.
- migrate_work_types() en startup (ruta_v=2 marca migrados/nuevos): molde->diseno_3d_molde_cera, ceras->ceras (si no encaja -> ceras_legacy), fundicion/serie->diseno_3d_personalizado, stl->diseno_3d_stl, grabado->grabado_laser, reparacion (Reparaciones->Reparación).
- NewOrderDialog: 6 tipos + subtipo Diseño 3D; checkbox "Requiere grabado láser" + notas_grabado (ceras, vulcanizado, 3D solo cera/molde cera/personalizado). OrderDetail alerta roja.
- OrderWork: "Etapa actual" solo de la cadena (etiqueta del paso); tipo con optgroup Diseño 3D. Se quitaron otra vez los botones rotos duplicados de OrderWork (dialog/setBusy); el maestro "Cerrar orden y entregar" de OrderDetail intacto. App.js: import duplicado de ProformaImportacion eliminado (rompía la compilación).
