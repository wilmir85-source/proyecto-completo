import { useRef, useState } from "react";
import { MoneyGate } from "@/lib/permissions";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { money, fmtDate, displayStage } from "@/lib/stages";
import { useAuth } from "@/context/AuthContext";
import { OrderPhotos } from "@/components/OrderPhotos";
import { OrderWork } from "@/components/OrderWork";
import { WorkActions } from "@/components/WorkActions";
import { RouteChain } from "@/components/RouteChain";
import { ResinTag } from "@/components/ResinTag";
import { StageTimes } from "@/components/StageTimes";
import { ImportTimeline, isImportOrder } from "@/components/ImportTimeline";
import { ArrivalNotice } from "@/components/ArrivalNotice";
import { stageDepts, useWorkRoutes } from "@/lib/workRoutes";
import { OrderPayments } from "@/components/OrderPayments";
import { OrderHistory } from "@/components/OrderHistory";
import { PdfButton } from "@/components/PdfButton";
import { ShareButton } from "@/components/ShareButton";
import { OrderMoldCard } from "@/components/OrderMoldCard";
import { ClientSpecs } from "@/components/ClientSpecs";
import { ReceiptGenerator } from "@/components/ReceiptGenerator";
import { DueBadge, StageBadge } from "@/components/Badges";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Trash2, CheckCircle2, RotateCcw, ShieldCheck, Loader2, PackageCheck, Phone, Mail } from "lucide-react";
import { parseNotes } from "@/lib/orderNotes";

const Section = ({ children }) => <div className="border-t border-[#c5a572]/20 pt-4 mt-2">{children}</div>;

const SPEC_FIELDS = [];

const Specs = ({ order, staff }) => {
  const rows = SPEC_FIELDS.filter(([k]) => order[k] !== undefined && order[k] !== null && order[k] !== "");
  if (staff && order.metodo_pago_anticipo) rows.push(["metodo_pago_anticipo", "Pago del anticipo"]);
  if (!rows.length) return null;
  return (
    <div data-testid="detail-specs">
      <div className="text-xs uppercase tracking-widest text-zinc-400 mb-2">Otros datos</div>
      <dl className="grid grid-cols-2 gap-2">
        {rows.map(([k, l]) => (
          <div key={k} className="bg-white/5 border border-white/5 rounded-lg p-2.5 min-w-0">
            <dt className="text-xs text-zinc-400">{l}</dt><dd className="text-sm text-zinc-100 break-words">{String(order[k])}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

const RouteBlock = ({ order }) => order.ruta ? (
  <div className="space-y-3 bg-black/20 border border-white/5 rounded-xl p-3" data-testid="detail-route">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <div className="text-sm font-bold uppercase tracking-wide text-zinc-200" data-testid="detail-route-label">Ruta de estaciones · {order.tipo_trabajo_label}</div>
      {order.paso_actual && <div className="text-sm font-semibold text-[#c5a572] tnum whitespace-nowrap" data-testid="detail-route-current">Ahora: {order.paso_actual} ({(order.paso ?? 0) + 1}/{order.ruta.length})</div>}
    </div>
    <RouteChain steps={order.ruta} current={order.paso} testid="detail-route-chain" />
    {order.resina && order.ruta.includes("Diseño 3D") && (
      <div className={order.stage === "Diseño 3D" ? "" : "opacity-70"}>
        <div className="text-xs text-zinc-400 mb-1">Resina para Diseño 3D:</div>
        <ResinTag resina={order.resina} />
      </div>
    )}
  </div>
) : (
  <div className="text-xs text-zinc-400 bg-white/5 border border-white/5 rounded-lg p-3" data-testid="detail-legacy-route">
    Pedido creado antes del sistema de rutas. Progreso manual. Tipo de trabajo: <b>Sin tipo definido</b>.
  </div>
);

export const OrderDetail = ({ order: current, users = [], onClose, onChange }) => {
  const { user } = useAuth();
  const last = useRef(null);
  if (current) last.current = current;
  const base = current || last.current;
  const [live, setLive] = useState(null);
  const order = live && base && live.id === base.id && (live.updated_at || "") >= (base.updated_at || "") ? live : base;
  const [busy, setBusy] = useState(false);

  // ✅ FUNCIÓN REFRESH CORREGIDA: hace refetch inmediato del backend
  const refresh = async (data) => { 
    if (data?.id) setLive(data); 
    onChange?.();
    // Refetch inmediato para asegurar datos frescos
    if (base?.id) {
      try {
        const r = await api.get(`/orders/${base.id}`);
        setLive(r.data);
      } catch (e) {
        console.error("Error refreshing order:", e);
      }
    }
  };

  const staff = ["admin", "ventas"].includes(user?.role);
  const { stage_depts } = useWorkRoutes();
  const myDepts = Array.isArray(user?.departamento) ? user.departamento : [user?.departamento].filter(Boolean);
  const canEdit = !!order && (staff || order.asignado_a === user?.id || stageDepts(order.stage, stage_depts).some((d) => myDepts.includes(d)));

  const isEntregado = order?.stage === "Entregado";
  const isTerminado = order?.stage === "Terminado";

  // ✅ TRABAJADOR: Marcar su trabajo como Terminado
  const marcarTerminado = async () => {
    if (!window.confirm("¿Confirmas que terminaste tu parte del trabajo? Se notificará a Ventas/Admin.")) return;
    setBusy(true);
    try {
      await api.patch(`/orders/${order.id}`, { stage: "Terminado", progreso: 100 });
      toast.success("¡Trabajo marcado como Terminado! Ventas/Admin ha sido notificado.");
      await refresh();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Error al marcar como terminado");
    }
    setBusy(false);
  };

  // ✅ ADMIN/VENTAS: Cerrar orden y entregar al cliente
  const cerrarYEntregar = async () => {
    if (!window.confirm("¿Confirmas que el cliente ya recibió el pedido y se cerró la cuenta?")) return;
    setBusy(true);
    try {
      await api.patch(`/orders/${order.id}`, { stage: "Entregado" });
      toast.success("¡Pedido entregado y cerrado con éxito!");
      await refresh();
      onClose?.();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Error al cerrar pedido");
    }
    setBusy(false);
  };

  // ✅ ADMIN/VENTAS: Reabrir pedido entregado
  const reabrirPedido = async () => {
    if (!window.confirm("¿Seguro que deseas reabrir este pedido? Volverá a Ventas y se reiniciará el proceso.")) return;
    setBusy(true);
    try {
      await api.post(`/orders/${order.id}/reabrir`);
      toast.success("Pedido reabierto y enviado a Ventas");
      await refresh();
      onClose?.();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Error al reabrir");
    }
    setBusy(false);
  };

  // ✅ ADMIN/VENTAS: Archivar/Cancelar pedido
  const archivarPedido = async () => {
    if (!window.confirm("¿Estás seguro de eliminar/cancelar este pedido? Se moverá al Historial.")) return;
    setBusy(true);
    try {
      await api.delete(`/orders/${order.id}`);
      toast.success("Pedido archivado");
      await refresh();
      onClose?.();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Error al archivar");
    }
    setBusy(false);
  };

  const btn = "w-full min-h-[48px] font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition-colors shadow-lg disabled:opacity-50";

  return (
    <Dialog open={!!current} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-lg md:max-w-2xl lg:max-w-[1200px] xl:max-w-[1320px] max-h-[85dvh] lg:max-h-[92vh] overflow-y-auto overflow-x-hidden overscroll-contain z-[100] bg-zinc-950/80 backdrop-blur-2xl border-[#c5a572]/40 p-5 lg:p-7 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-7 shadow-2xl rounded-2xl" data-testid="order-detail">
        {order && (
          <>
            <DialogHeader>
              <DialogTitle className="font-display text-2xl text-gold-gradient pr-8 break-words">{order.cliente}</DialogTitle>
            </DialogHeader>

            <div className="inline-block max-w-full break-all text-xs font-mono font-bold text-[#c5a572] bg-[#c5a572]/10 px-2 py-0.5 rounded border border-[#c5a572]/30 mb-2 mt-1 tracking-widest" data-testid="detail-folio">
              FOLIO: {order.folio || "S/N"}
            </div>

            {/* Contact info row — telefono + correo visible arriba */}
            {(order.telefono_cliente || order.correo_cliente) && (
              <div className="flex flex-wrap gap-4 mb-3 text-sm" data-testid="detail-contact">
                {order.telefono_cliente && (
                  <span className="flex items-center gap-2 bg-white/5 dark:bg-black/20 border border-white/5 rounded-xl px-3 py-2">
                    <Phone className="w-4 h-4 text-zinc-400 shrink-0" />
                    <span className="text-zinc-200 font-medium">{order.telefono_cliente}</span>
                  </span>
                )}
                {order.correo_cliente && (
                  <span className="flex items-center gap-2 bg-white/5 dark:bg-black/20 border border-white/5 rounded-xl px-3 py-2">
                    <Mail className="w-4 h-4 text-zinc-400 shrink-0" />
                    <span className="text-zinc-300">{order.correo_cliente}</span>
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 items-start">
              <div className="lg:sticky lg:top-0 min-w-0">
                <div className="rounded-2xl border border-[#c5a572]/30 bg-black/5 dark:bg-black/30 p-3">
                  <OrderPhotos order={order} onChange={refresh} readOnly={!canEdit} />
                </div>
              </div>

              <div className="space-y-4 min-w-0">
                <div className="flex flex-wrap gap-2 items-center">
                  <StageBadge stage={displayStage(order)} />
                  <DueBadge status={order.estado_entrega} testid="detail-due-status" />
                  <span className="text-sm font-medium text-zinc-300 whitespace-nowrap tnum">Entrega: <span className="text-zinc-100 font-semibold">{fmtDate(order.fecha_entrega)}</span></span>
                </div>

                {order.requiere_grabado && (
                  <div className="rounded-xl border-2 border-red-600 bg-red-600/15 px-4 py-3" role="alert" data-testid="detail-grabado-alert">
                    <div className="text-base font-extrabold uppercase tracking-wide text-red-500">⚠️ REQUIERE GRABADO LÁSER: dejar superficie lisa</div>
                    {order.notas_grabado && <div className="text-sm text-red-300 mt-1 whitespace-pre-line">{order.notas_grabado}</div>}
                  </div>
                )}

                {/* Notas del pedido — bloque prominente */}
                {parseNotes(order.notas).free && (
                  <div className="rounded-xl bg-amber-500/10 border-l-4 border-amber-500/60 px-4 py-4" data-testid="detail-notes-block">
                    <div className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-2">Notas del pedido</div>
                    <p className="text-base text-stone-900 dark:text-amber-100 whitespace-pre-line leading-relaxed break-words">
                      {parseNotes(order.notas).free}
                    </p>
                  </div>
                )}

                <ClientSpecs order={order} suppressFreeNotes />
                <RouteBlock order={order} />
                <Specs order={order} staff={staff} />
                {order.molde_id && <OrderMoldCard moldId={order.molde_id} />}

                {order.requiere_anticipo === false && order.precio > 0 && (
                  <div className="text-xs bg-emerald-950/30 border border-emerald-800/40 rounded-lg px-3 py-2 flex items-center gap-2 text-emerald-300" data-testid="detail-trusted-client">
                    <ShieldCheck className="w-4 h-4" />
                    <span className="font-bold">Cliente de confianza (sin anticipo obligatorio)</span>
                  </div>
                )}

                <div className="text-xs text-zinc-400 flex flex-wrap gap-x-6 gap-y-2 bg-black/20 p-3 rounded-lg">
                  <MoneyGate><span>Precio: <span className="text-gold-gradient font-bold text-sm">{money(order.precio)}</span></span></MoneyGate>
                  {order.creado_por && <span>Creado por: <span className="text-zinc-200">{order.creado_por}</span></span>}
                </div>

                <div className="flex flex-col gap-2 min-w-0 [&_button]:whitespace-normal [&_button]:h-auto [&_button]:min-h-[48px] [&_button]:py-3 [&_a]:whitespace-normal [&_a]:h-auto [&_a]:min-h-[48px]" data-testid="detail-actions">
                  {canEdit && <PdfButton order={order} />}
                  {staff && <ShareButton order={order} />}
                  {staff && (isEntregado || order.is_archived) && <ReceiptGenerator order={order} />}
                </div>

                <div className="flex flex-col gap-3 pt-4 border-t border-[#c5a572]/20">
                  {canEdit && !staff && !order.ruta && !isTerminado && !isEntregado && (
                    <button onClick={marcarTerminado} disabled={busy} data-testid="btn-mark-finished" className={`${btn} bg-blue-600 hover:bg-blue-500 text-white`}>
                      {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <PackageCheck className="w-5 h-5" />} Marcar mi trabajo como Terminado
                    </button>
                  )}
                  {staff && !isEntregado && (
                    <button onClick={cerrarYEntregar} disabled={busy} data-testid="btn-mark-delivered" className={`${btn} bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-900/40`}>
                      {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />} 🔒 Cerrar orden y entregar al cliente
                    </button>
                  )}
                  {staff && isEntregado && (
                    <button onClick={reabrirPedido} disabled={busy} data-testid="btn-reopen-order" className={`${btn} bg-amber-500 hover:bg-amber-400 text-black`}>
                      {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <RotateCcw className="w-5 h-5" />} Reabrir pedido (volver a Ventas)
                    </button>
                  )}
                  {staff && (
                    <button onClick={archivarPedido} disabled={busy} data-testid="btn-archive-order" className={`${btn} shadow-none bg-zinc-900/50 border border-red-900/50 hover:bg-red-950/40 text-red-400 font-medium`}>
                      <Trash2 className="w-5 h-5" /> {isEntregado ? "Archivar pedido" : "Eliminar / Cancelar pedido"}
                    </button>
                  )}
                  {!staff && isTerminado && (
                    <div className="flex items-center gap-2 text-xs text-zinc-400 bg-blue-950/20 border border-blue-800/30 rounded-lg px-3 py-2">
                      <ShieldCheck className="w-4 h-4 shrink-0" /> Trabajo terminado. Ventas/Admin debe cerrar la orden y entregar al cliente.
                    </div>
                  )}
                  {!staff && isEntregado && (
                    <div className="flex items-center gap-2 text-xs text-zinc-400 bg-emerald-950/20 border border-emerald-800/30 rounded-lg px-3 py-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" /> Pedido entregado al cliente. Solo Admin/Ventas pueden reabrirlo.
                    </div>
                  )}
                </div>

                {canEdit && !isEntregado && <Section><WorkActions key={`${order.id}-${order.stage}-${order.paso}-${!!order.pausa}`} order={order} onChange={refresh} /></Section>}
                <Section>{canEdit
                  ? <OrderWork key={`${order.id}-${order.progreso}`} order={order} staff={staff} users={users} onChange={refresh} />
                  : <div className="text-xs text-zinc-400 bg-zinc-900/60 border border-white/5 rounded-lg p-3" data-testid="detail-readonly-hint">Solo lectura: este trabajo está en {order.stage}{order.asignado_nombre ? ` con ${order.asignado_nombre}` : ""}. Puedes actualizarlo cuando llegue a tu departamento o te lo asignen.</div>}</Section>
                <MoneyGate><Section><OrderPayments order={order} onChange={refresh} /></Section></MoneyGate>
                {isImportOrder(order) && <Section><ImportTimeline order={order} />{staff && <ArrivalNotice key={order.id} order={order} onChange={refresh} />}</Section>}
                <Section><StageTimes order={order} /></Section>
                <Section><OrderHistory order={order} onChange={refresh} readOnly={!canEdit} /></Section>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
