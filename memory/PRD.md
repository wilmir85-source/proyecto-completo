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
## Backlog
- P1: Notify requester when requisition status changes; delete requisition.
- P2: Duplicate TERMINADO badges in detail.
- P2: Exclude archived orders from active stats; dark-themed date picker.
