import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { STAGES, PAUSE_REASONS, RETURN_REASONS, apiError, returnOptions, suggestReturn } from "@/lib/stages";
import { useFinishOrder } from "@/components/FinishOrderDialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

const btn = "w-full min-h-[52px] rounded-xl text-sm font-semibold px-4 transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed";
const sel = "w-full h-12 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm text-zinc-200";

// Step-specific action labels — make it clear what the button does
const STEP_LABEL = {
  "Impresión": "✅ Iniciar impresión 3D",
  "Impreso": "✅ Impresión terminada",
  "STL Terminado": "✅ STL Terminado",
  "Ceras e Inyección": "📤 Enviar a Ceras e Inyección",
  "Ceras": "✅ Inyectado / Listo",
  "Inyección": "📤 Enviar a Inyección",
  "Vulcanizado": "✅ Vulcanizado listo",
  "Casting": "🔥 Enviar a Casting / Fundición",
  "Limado y Terminado": "🧹 Listo — Enviar a Limado",
  "Fabricación": "⚒️ Enviado a Fabricación",
  "Reparación": "🔧 Iniciar reparación",
  "Reparaciones": "✅ Reparación terminada",
  "Grabado Láser": "🔤 Enviar a Grabado Láser",
  "Terminado": "✅ Listo — Entregar a Admin/Ventas",
  "Entregado": "🎉 Entregado al cliente",
  // Import steps
  "Comprada (USA)": "🛒 Comprada en USA",
  "En Bodega USA": "📦 En Bodega USA",
  "En Vuelo a GT": "✈️ En Vuelo a Guatemala",
  "En Aduana (GT)": "🛃 En Aduana (GT)",
  "Lista en Taller": "🏭 Lista en Taller",
};

const advanceLabel = (step, isImport) => STEP_LABEL[step] || (isImport ? `📦 Avanzar a ${step}` : `✅ Listo — Enviar a ${step}`);

const ReasonDialog = ({ open, onClose, title, reasons, confirmLabel, confirmCls, onConfirm, children, testid, onMotivoChange }) => {
  const [motivo, setMotivoRaw] = useState("");
  const setMotivo = (m) => { setMotivoRaw(m); onMotivoChange?.(m); };
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (motivo.trim().length < 2) return toast.error("Escribe el motivo");
    setSaving(true);
    const ok = await onConfirm(motivo.trim());
    setSaving(false);
    if (ok) { setMotivo(""); onClose(); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="z-[120] w-[calc(100vw-1.5rem)] max-w-md bg-zinc-950 border-white/10 rounded-2xl" data-testid={testid}>
        <DialogHeader><DialogTitle className="font-display text-2xl">{title}</DialogTitle></DialogHeader>
        <div className="flex flex-wrap gap-2">
          {reasons.map((r) => (
            <button key={r} type="button" onClick={() => setMotivo(r === "Otro" ? "" : r)} data-testid={`${testid}-chip-${r}`}
              className={`min-h-[44px] px-3 rounded-full text-sm border ${motivo === r ? "bg-[#c5a572]/20 border-[#c5a572]/60 text-[#e3c993]" : "border-white/10 text-zinc-300"}`}>{r}</button>
          ))}
        </div>
        <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (obligatorio)" rows={3} className="bg-zinc-900 border-zinc-800" data-testid={`${testid}-input`} />
        {children?.(motivo)}
        <button onClick={submit} disabled={saving} className={`${btn} ${confirmCls}`} data-testid={`${testid}-confirm`}>{saving ? "Guardando..." : confirmLabel}</button>
      </DialogContent>
    </Dialog>
  );
};

const LegacyNext = ({ order, value, onChange }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} className={sel} aria-label="Enviar a" data-testid="legacy-next-select">
    {STAGES.filter((s) => s !== order.stage && s !== "Entregado").map((s) => <option key={s} value={s}>{s}</option>)}
  </select>
);

export const WorkActions = ({ order, onChange }) => {
  const { notifyFinished } = useFinishOrder();
  const routed = !!order.ruta;
  const idx = order.paso ?? 0;
  const paused = !!order.pausa;
  const closed = ["Terminado", "Entregado"].includes(order.stage);
  const isImport = order.tipo_trabajo === "importacion" || order.tipo === "Importación de máquinas";
  const legacyImport = !routed && isImport;
  const legacyDefault = STAGES[STAGES.indexOf(order.stage) + 1] !== "Entregado" ? STAGES[STAGES.indexOf(order.stage) + 1] || "Terminado" : "Terminado";
  const [legacyNext, setLegacyNext] = useState(legacyDefault);
  const [modal, setModal] = useState(null);
  const backOpts = routed ? returnOptions(order.ruta, idx) : STAGES.filter((s) => s !== order.stage && s !== "Entregado");
  const [destino, setDestino] = useState(null);

  const call = async (path, body, msg) => {
    try {
      const { data } = await api.post(`/orders/${order.id}/${path}`, body);
      toast.success(msg);
      if (data.stage === "Terminado" && order.stage !== "Terminado") notifyFinished(data);
      onChange();
      return true;
    } catch (e) { toast.error(apiError(e)); return false; }
  };

  const next = routed ? order.siguiente_paso : legacyNext;
  const openReturn = () => { setDestino(routed ? suggestReturn(order.ruta, idx) : backOpts[0]); setModal("return"); };

  return (
    <div className="space-y-3" data-testid="work-actions">
      {paused && (
        <div className="rounded-xl border border-amber-500/50 bg-amber-500/10 text-amber-200 p-3 text-sm" data-testid="pause-banner">
          ⏸️ <b>Pausado en {order.pausa.etapa}</b>: {order.pausa.motivo}
          <div className="text-xs text-amber-300/80 mt-1">Por {order.pausa.usuario}</div>
        </div>
      )}
      {!closed && !paused && next && !legacyImport && (
        <>
          {!routed && <LegacyNext order={order} value={legacyNext} onChange={setLegacyNext} />}
          <button onClick={() => call("avanzar", routed ? {} : { destino: next }, `Enviado a ${next}`)} data-testid="btn-work-next"
            className={`${btn} bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-lg shadow-emerald-900/30`}>
            {advanceLabel(next, isImport)}
          </button>
        </>
      )}
      <div className="grid grid-cols-2 gap-3">
        {!closed && !paused && (
          <button onClick={() => setModal("pause")} data-testid="btn-work-pause" className={`${btn} bg-amber-500/15 border border-amber-500/50 text-amber-300`}>⏸️ Pausar trabajo</button>
        )}
        {paused && (
          <button onClick={() => call("reanudar", {}, "Trabajo reanudado")} data-testid="btn-work-resume" className={`${btn} bg-emerald-800 text-white`}>▶️ Reanudar</button>
        )}
        {backOpts.length > 0 && order.stage !== "Entregado" && (
          <button onClick={openReturn} data-testid="btn-work-return" className={`${btn} bg-red-500/15 border border-red-500/50 text-red-300`}>🔄 Regresar / Pieza arruinada</button>
        )}
      </div>

      <ReasonDialog open={modal === "pause"} onClose={() => setModal(null)} title="Pausar trabajo" reasons={PAUSE_REASONS} testid="pause-dialog"
        confirmLabel="⏸️ Pausar" confirmCls="bg-amber-500 text-black" onConfirm={(motivo) => call("pausar", { motivo }, "Trabajo pausado")} />
      <ReasonDialog open={modal === "return"} onClose={() => setModal(null)} title="Regresar pedido" reasons={RETURN_REASONS} testid="return-dialog"
        confirmLabel={`🔄 Regresar a ${destino || "…"}`} confirmCls="bg-red-600 text-white"
        onConfirm={(motivo) => call("regresar", { motivo, destino }, `Regresado a ${destino}`)}
        onMotivoChange={(m) => routed && setDestino(suggestReturn(order.ruta, idx, m))}>
        {(motivo) => {
          const sugerido = routed ? suggestReturn(order.ruta, idx, motivo) : null;
          return (
            <div className="space-y-2">
              <div className="text-xs uppercase tracking-widest text-zinc-400">Departamento de destino</div>
              <select value={destino || ""} onChange={(e) => setDestino(e.target.value)} className={sel} data-testid="return-destino">
                {backOpts.map((s) => <option key={s} value={s}>{s}{s === sugerido ? " (sugerido)" : ""}</option>)}
              </select>
              {sugerido && sugerido !== destino && (
                <button type="button" onClick={() => setDestino(sugerido)} className="text-sm text-[#e3c993] underline min-h-[44px]" data-testid="return-use-suggested">Usar sugerido: {sugerido}</button>
              )}
            </div>
          );
        }}
      </ReasonDialog>
    </div>
  );
};
