import { useState } from "react";
import { MessageCircle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { waPhone, apiError } from "@/lib/stages";
import { useBrand } from "@/hooks/useBrand";
import { importSteps } from "@/components/ImportTimeline";

export const atWorkshop = (o) => importSteps(o).some((s) => s.step === "Lista en Taller" && s.current);

export const ArrivalNotice = ({ order, onChange }) => {
  const brand = useBrand();
  const [phone, setPhone] = useState(order.telefono_cliente || "");
  if (!atWorkshop(order)) return null;
  const digits = phone.replace(/\D/g, "");
  const tel = digits.length >= 8 ? waPhone(phone, brand.codigo_pais || "502") : "";
  const msg = `Hola ${order.cliente.split(" ")[0]}, ¡buenas noticias! Tu ${order.descripcion} ya llegó a nuestro taller de ${brand.nombre || "Mundo de Joyas"} (pedido ${order.folio}). Te escribimos para coordinar la entrega.`;
  const send = async () => {
    if (!tel) return toast.error("Escribe el teléfono del cliente");
    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(msg)}`, "_blank");
    try {
      if (phone !== (order.telefono_cliente || "")) await api.patch(`/orders/${order.id}`, { telefono_cliente: phone });
      await api.post(`/orders/${order.id}/aviso-llegada`);
      onChange?.();
    } catch (e) { toast.error(apiError(e)); }
  };
  return (
    <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-3" data-testid="arrival-notice">
      <div className="text-sm font-semibold text-emerald-400">La máquina ya llegó al taller</div>
      {order.aviso_llegada_at
        ? <div className="text-xs text-zinc-400 flex items-center gap-1.5" data-testid="arrival-notice-sent"><CheckCircle2 className="w-4 h-4 text-emerald-400" />Cliente avisado el {new Date(order.aviso_llegada_at).toLocaleString("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</div>
        : <div className="text-xs text-zinc-400">Avisa a {order.cliente} con el mensaje listo; solo toca Enviar en WhatsApp.</div>}
      {!order.telefono_cliente && (
        <Input type="tel" placeholder="Teléfono del cliente" value={phone} onChange={(e) => setPhone(e.target.value)} className="bg-zinc-900 border-zinc-800" data-testid="arrival-notice-phone" />
      )}
      <button onClick={send} disabled={!tel} data-testid="btn-arrival-whatsapp"
        className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-black font-medium flex items-center justify-center gap-2 transition-colors">
        <MessageCircle className="w-5 h-5" />{order.aviso_llegada_at ? "Enviar aviso de nuevo" : "Avisar al cliente por WhatsApp"}
      </button>
    </div>
  );
};
