import { useRef, useState } from "react";
import { MoneyGate } from "@/lib/permissions";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { money, fmtDate, SUBTIPOS_DISENO } from "@/lib/stages";
import { useAuth } from "@/context/AuthContext";
import { OrderPhotos } from "@/components/OrderPhotos";
import { OrderWork } from "@/components/OrderWork";
import { OrderPayments } from "@/components/OrderPayments";
import { OrderHistory } from "@/components/OrderHistory";
import { PdfButton } from "@/components/PdfButton";
import { ShareButton } from "@/components/ShareButton";
import { DueBadge, StageBadge } from "@/components/Badges";
import { ClientSpecs } from "@/components/ClientSpecs";
import { ReceiptGenerator } from "@/components/ReceiptGenerator";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Trash2, CheckCircle2, RotateCcw, ShieldAlert, ShieldCheck, Loader2, PackageCheck } from "lucide-react";

const Section = ({ children }) => <div className="border-t border-[#c5a572]/20 pt-4 mt-2">{children}</div>;

const getSubtipoLabel = (subTipo) => {
  if (!subTipo) return null;
  const encontrado = SUBTIPOS_DISENO?.find((s) => s.value === subTipo);
  return encontrado ? encontrado.label : subTipo;
};

export const OrderDetail = ({ order: current, users = [], onClose, onChange }) => {
  const { user } = useAuth();
  const last = useRef(null);
  if (current) last.current = current;
  const order = current || last.current;
  const staff = ["admin", "ventas"].includes(user?.role);
  const canEdit = !!order && (staff || order.asignado_a === user?.id || order.stage === user?.departamento);
  const [busy, setBusy] = useState(false);

  const isEntregado = order?.stage === "Entregado";
  const isTerminado = order?.stage === "Terminado";

  // ✅ TRABAJADOR: Marcar su trabajo como Terminado
  const marcarTerminado = async () => {
    if (!confirm("¿Confirmas que terminaste tu parte del trabajo? Se notificará a Ventas/Admin.")) return;
    setBusy(true);
    try {
      await api.patch(`/orders/${order.id}`, { stage: "Terminado", progreso: 100 });
      toast.success("¡Trabajo marcado como Terminado! Ventas/Admin ha sido notificado.");
      onChange?.();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Error al marcar como terminado");
    }
    setBusy(false);
  };

  // ✅ ADMIN/VENTAS: Cerrar orden y entregar al cliente
  const cerrarYEntregar = async () => {
    if (!confirm("¿Confirmas que el cliente ya recibió el pedido y se cerró la cuenta?")) return;
    setBusy(true);
    try {
      await api.patch(`/orders/${order.id}`, { stage: "Entregado" });
      toast.success("¡Pedido entregado y cerrado con éxito!");
      onChange?.();
      onClose?.();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Error al cerrar pedido");
    }
    setBusy(false);
  };

  // ✅ ADMIN/VENTAS: Reabrir pedido entregado
  const reabrirPedido = async () => {
    if (!confirm("¿Seguro que deseas reabrir este pedido? Volverá a Ventas y se reiniciará el proceso.")) return;
    setBusy(true);
    try {
      await api.post(`/orders/${order.id}/reabrir`);
      toast.success("Pedido reabierto y enviado a Ventas");
      onChange?.();
      onClose?.();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Error al reabrir");
    }
    setBusy(false);
  };

  // ✅ ADMIN/VENTAS: Archivar/Cancelar pedido
  const archivarPedido = async () => {
    if (!confirm("¿Estás seguro de eliminar/cancelar este pedido? Se moverá al Historial.")) return;
    setBusy(true);
    try {
      await api.delete(`/orders/${order.id}`);
      toast.success("Pedido archivado");
      onChange?.();
      onClose?.();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Error al archivar");
    }
    setBusy(false);
  };

  return (
    <Dialog open={!!current} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-lg md:max-w-2xl lg:max-w-[1200px] xl:max-w-[1320px] max-h-[85vh] lg:max-h-[92vh] overflow-y-auto z-[100] bg-zinc-950/80 backdrop-blur-2xl border-[#c5a572]/40 p-5 lg:p-7 shadow-2xl rounded-2xl">
        {order && (
          <>
            <DialogHeader>
              <DialogTitle className="font-display text-2xl text-gold-gradient pr-8">{order.cliente}</DialogTitle>
            </DialogHeader>

            <div className="inline-block text-xs font-mono font-bold text-[#c5a572] bg-[#c5a572]/10 px-2 py-0.5 rounded border border-[#c5a572]/30 mb-3 mt-1 tracking-widest">
              FOLIO: {order.folio || "S/N"}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)] gap-6 lg:gap-8 items-start">

              <div className="space-y-4 lg:col-start-2 lg:row-start-1">
                <div className="flex flex-wrap gap-2 items-center">
                  <StageBadge stage={order.stage} />
                  <DueBadge status={order.estado_entrega} testid="detail-due-status" />
                  <span className="text-xs text-zinc-400">Entrega: <span className="text-zinc-200">{fmtDate(order.fecha_entrega)}</span></span>
                </div>

                <ClientSpecs order={order} />

                {order.sub_tipo_3d && (
                  <div className="text-xs bg-blue-950/30 border border-blue-800/40 rounded-lg px-3 py-2 text-blue-300">
                    <span className="font-bold">Tipo de entrega:</span> {getSubtipoLabel(order.sub_tipo_3d)}
                  </div>
                )}

                {order.requiere_anticipo && (
                  <div className="text-xs bg-amber-950/30 border border-amber-800/40 rounded-lg px-3 py-2 flex items-center gap-2 text-amber-300">
                    <ShieldAlert className="w-4 h-4" />
                    <span className="font-bold">Requiere 50% de anticipo para iniciar el trabajo</span>
                  </div>
                )}
                {!order.requiere_anticipo && order.precio > 0 && (
                  <div className="text-xs bg-emerald-950/30 border border-emerald-800/40 rounded-lg px-3 py-2 flex items-center gap-2 text-emerald-300">
                    <ShieldCheck className="w-4 h-4" />
                    <span className="font-bold">Cliente de confianza (sin anticipo obligatorio)</span>
                  </div>
                )}

                <div className="text-xs text-zinc-400 flex flex-wrap gap-x-6 gap-y-2 bg-black/20 p-3 rounded-lg">
                  {order.telefono_cliente && <span>Teléfono: <span className="text-zinc-200">{order.telefono_cliente}</span></span>}
                  <MoneyGate><span>Precio: <span className="text-gold-gradient font-bold text-sm">{money(order.precio)}</span></span></MoneyGate>
                  {order.creado_por && <span>Creado por: <span className="text-zinc-200">{order.creado_por}</span></span>}
                </div>

                <div className="flex flex-col gap-2">
                  {canEdit && <PdfButton order={order} />}
                  {staff && <ShareButton order={order} />}
                  {staff && (isEntregado || order.is_archived) && <ReceiptGenerator order={order} />}
                </div>

                {/* ✅ BOTONES DE ACCIÓN SEGÚN ROL Y ESTADO */}
                <div className="flex flex-col gap-3 mt-4 pt-4 border-t border-[#c5a572]/20">
                  
                  {/* TRABAJADOR: Marcar como Terminado (su parte del trabajo) */}
                  {canEdit && !staff && !isTerminado && !isEntregado && (
                    <button
                      onClick={marcarTerminado}
                      disabled={busy}
                      className="w-full bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg disabled:opacity-50"
                    >
                      {busy && <Loader2 className="w-5 h-5 animate-spin" />}
                      <PackageCheck className="w-5 h-5" /> ✅ Marcar mi trabajo como Terminado
                    </button>
                  )}

                  {/* ADMIN/VENTAS: Cerrar orden y entregar (solo si está Terminado) */}
                  {staff && isTerminado && (
                    <button
                      onClick={cerrarYEntregar}
                      disabled={busy}
                      className="w-full bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-900/40 disabled:opacity-50"
                    >
                      {busy && <Loader2 className="w-5 h-5 animate-spin" />}
                      <CheckCircle2 className="w-5 h-5" /> 🔒 Cerrar Orden y Entregar al Cliente
                    </button>
                  )}

                  {/* ADMIN/VENTAS: Reabrir pedido (solo si está Entregado) */}
                  {staff && isEntregado && (
                    <button
                      onClick={reabrirPedido}
                      disabled={busy}
                      className="w-full bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-black font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg disabled:opacity-50"
                    >
                      {busy && <Loader2 className="w-5 h-5 animate-spin" />}
                      <RotateCcw className="w-5 h-5" /> 🔄 Reabrir Pedido (Volver a Ventas)
                    </button>
                  )}

                  {/* ADMIN/VENTAS: Archivar (siempre disponible) */}
                  {staff && (
                    <button
                      onClick={archivarPedido}
                      disabled={busy}
                      className="w-full bg-zinc-900/50 border border-red-900/50 hover:bg-red-950/40 text-red-400 font-medium py-3 rounded-xl flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="w-5 h-5" /> {isEntregado ? "Archivar Pedido" : "Eliminar / Cancelar Pedido"}
                    </button>
                  )}

                  {/* AVISO para trabajadores cuando el pedido ya está Terminado */}
                  {!staff && isTerminado && (
                    <div className="flex items-center gap-2 text-[11px] text-zinc-400 bg-blue-950/20 border border-blue-800/30 rounded-lg px-3 py-2">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      Trabajo terminado. Ventas/Admin debe cerrar la orden y entregar al cliente.
                    </div>
                  )}

                  {/* AVISO para trabajadores cuando el pedido ya está Entregado */}
                  {!staff && isEntregado && (
                    <div className="flex items-center gap-2 text-[11px] text-zinc-400 bg-emerald-950/20 border border-emerald-800/30 rounded-lg px-3 py-2">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      Pedido entregado al cliente. Solo Admin/Ventas pueden reabrirlo.
                    </div>
                  )}
                </div>

                <Section>
                  {canEdit
                    ? <OrderWork key={`${order.id}-${order.progreso}`} order={order} staff={staff} users={users} onChange={onChange} />
                    : <div className="text-xs text-zinc-400 bg-zinc-900/60 border border-white/5 rounded-lg p-3">
                        Solo lectura: este trabajo está en {order.stage}{order.asignado_nombre ? ` con ${order.asignado_nombre}` : ""}.
                      </div>
                  }
                </Section>
                <MoneyGate><Section><OrderPayments order={order} onChange={onChange} /></Section></MoneyGate>
                <Section><OrderHistory order={order} onChange={onChange} readOnly={!canEdit} /></Section>
              </div>

              <div className="lg:col-start-1 lg:row-start-1 lg:sticky lg:top-0">
                <div className="rounded-2xl border border-[#c5a572]/30 bg-black/30 p-3">
                  <OrderPhotos order={order} onChange={onChange} readOnly={!canEdit} />
                </div>
              </div>

            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
