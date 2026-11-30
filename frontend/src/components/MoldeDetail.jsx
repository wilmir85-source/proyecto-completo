import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Save, Copy, Trash2, X, Loader2 } from "lucide-react";
import { MoldeForm, Section } from "@/components/MoldeForm";
import { toForm, toPayload } from "@/lib/molds";
import { fmtDate } from "@/lib/stages";

export const moldDialogCls = "z-[110] w-[calc(100vw-1.5rem)] max-w-3xl max-h-[90dvh] overflow-y-auto overscroll-contain rounded-3xl p-0 bg-[var(--m-inset)] border border-[#c5a572]/40 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)] [&>button.absolute]:hidden";

export const DialogBar = ({ title, sub, onClose }) => (
  <div className="sticky top-0 z-20 flex items-start justify-between gap-3 px-5 sm:px-7 pt-5 pb-4 bg-[var(--m-inset)]/95 backdrop-blur-xl border-b border-[#c5a572]/20">
    <DialogHeader className="text-left min-w-0">
      <DialogTitle className="font-display text-2xl sm:text-3xl text-gold-gradient break-words">{title}</DialogTitle>
      <DialogDescription className="text-sm text-[var(--m-muted)]">{sub}</DialogDescription>
    </DialogHeader>
    <button type="button" onClick={onClose} aria-label="Cerrar" className="shrink-0 w-11 h-11 rounded-full border border-[var(--m-border)] bg-[var(--m-surface)] flex items-center justify-center hover:border-[#c5a572]/60 active:scale-95 transition-[border-color,transform]" data-testid="mold-dialog-close"><X className="w-5 h-5" /></button>
  </div>
);

const Stat = ({ label, value, testid }) => (
  <div className="rounded-xl bg-[var(--m-surface)] border border-[var(--m-border)] p-3"><div className="text-[11px] text-[var(--m-muted)]">{label}</div><div className="text-base font-semibold text-[var(--m-text)] mt-0.5" data-testid={testid}>{value}</div></div>
);

const actBtn = "min-h-[48px] px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-[background-color,transform] disabled:opacity-50";

export const MoldeDetail = ({ moldId, libraries: libsProp, onClose, onChanged, onOpenOther, readOnly = false }) => {
  const [mold, setMold] = useState(null);
  const { user } = useAuth();
  const [form, setForm] = useState(null);
  const [libraries, setLibraries] = useState(libsProp || []);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    setMold(null); setForm(null);
    if (!moldId) return;
    api.get(`/molds/${moldId}`).then((r) => { setMold(r.data); setForm(toForm(r.data)); }).catch(() => { toast.error("No se pudo abrir el molde"); onClose(); });
    if (!libsProp) api.get("/libraries").then((r) => setLibraries(r.data)).catch(() => {});
  }, [moldId]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (kind, fn) => { setBusy(kind); try { await fn(); } catch (e) { toast.error(e.response?.data?.detail || "Ocurrió un error"); } setBusy(""); };
  const save = () => run("save", async () => {
    if (!form.nombre.trim()) throw { response: { data: { detail: "Escribe el nombre del molde" } } };
    const { data } = await api.put(`/molds/${mold.id}`, toPayload(form));
    setMold(data); toast.success("Cambios guardados"); onChanged?.();
  });
  const duplicate = () => run("dup", async () => {
    const { data } = await api.post(`/molds/${mold.id}/duplicate`);
    toast.success(`Copia creada: ${data.numero}`); onChanged?.(); onOpenOther?.(data.id);
  });
  const remove = () => {
    if (!window.confirm(`¿Eliminar el molde ${mold.numero}? Esta acción no se puede deshacer.`)) return;
    run("del", async () => { await api.delete(`/molds/${mold.id}`); toast.success("Molde eliminado"); onChanged?.(); onClose(); });
  };

  return (
    <Dialog open={!!moldId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={moldDialogCls} data-testid="mold-detail">
        <DialogBar title={mold ? form?.nombre || "Molde" : "Cargando…"} sub={mold ? <span className="font-mono text-[var(--m-gold)]">{mold.numero}</span> : "Abriendo ficha"} onClose={onClose} />
        {!form ? <div className="py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#c5a572]" /></div> : (
          <div className="px-5 sm:px-7 py-5 space-y-5">
            <fieldset disabled={readOnly} className="min-w-0"><MoldeForm form={form} setForm={setForm} libraries={libsProp || libraries} /></fieldset>
            <Section n={6} title="Estadísticas">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Stat label="Fecha de creación" value={fmtDate(mold.created_at)} testid="mold-stat-created" />
                <Stat label="Veces usado en pedidos" value={mold.veces_usado || 0} testid="mold-stat-used" />
                <Stat label="Última vez usado" value={mold.ultimo_uso ? fmtDate(mold.ultimo_uso) : "Nunca"} testid="mold-stat-last" />
              </div>
            </Section>
          </div>
        )}
        {form && !readOnly && (
          <div className="sticky bottom-0 z-20 grid grid-cols-2 sm:grid-cols-4 gap-2 px-5 sm:px-7 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] bg-[var(--m-inset)]/95 backdrop-blur-xl border-t border-[#c5a572]/20">
            <button type="button" onClick={save} disabled={!!busy} className={`${actBtn} btn-gold col-span-2 sm:col-span-1`} data-testid="btn-mold-save">{busy === "save" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Guardar cambios</button>
            <button type="button" onClick={duplicate} disabled={!!busy} className={`${actBtn} border border-[#c5a572]/40 text-[var(--m-gold)] hover:bg-[#c5a572]/10`} data-testid="btn-mold-duplicate">{busy === "dup" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />} Duplicar</button>
            <button type="button" onClick={remove} disabled={!!busy} className={`${actBtn} border border-red-500/30 text-[var(--m-danger)] hover:bg-red-500/10`} data-testid="btn-mold-delete"><Trash2 className="w-4 h-4" /> Eliminar</button>
            <button type="button" onClick={onClose} className={`${actBtn} col-span-2 sm:col-span-1 bg-[var(--m-surface-2)] text-[var(--m-text)]`} data-testid="btn-mold-close"><X className="w-4 h-4" /> Cerrar</button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
