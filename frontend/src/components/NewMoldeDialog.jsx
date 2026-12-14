import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Loader2, Plus, Save } from "lucide-react";
import { MoldeForm } from "@/components/MoldeForm";
import { moldDialogCls, DialogBar } from "@/components/MoldeDetail";
import { EMPTY_MOLD, toPayload } from "@/lib/molds";

export const NewMoldeDialog = ({ open, onClose, libraries, defaultLib = "", defaultCat = "", onCreated }) => {
  const { user } = useAuth();
  const [form, setForm] = useState(EMPTY_MOLD);
  const [busy, setBusy] = useState("");
  const [made, setMade] = useState(0);
  const reset = async (keep) => {
    const { data } = await api.get("/molds/next-number");
    setForm({ ...EMPTY_MOLD, libreria_id: keep?.libreria_id ?? defaultLib, categoria: keep?.categoria || defaultCat || "Anillo", subcategoria: keep?.subcategoria || "", numero: data.numero });
  };
  useEffect(() => { if (open) { setMade(0); reset().catch(() => toast.error("No se pudo generar el número")); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (again) => {
    if (!form.nombre.trim()) return toast.error("Escribe el nombre del molde");
    setBusy(again ? "again" : "save");
    try {
      const { data } = await api.post("/molds", toPayload(form));
      toast.success(`Molde ${data.numero} creado`);
      onCreated?.();
      if (again) { setMade((n) => n + 1); await reset(form); } else onClose();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Error al guardar");
      if (e.response?.status === 409) await reset(form).catch(() => {});
    }
    setBusy("");
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={moldDialogCls} data-testid="new-mold-dialog">
        <DialogBar title="Nuevo molde" sub={made ? `${made} creado${made > 1 ? "s" : ""} en esta sesión` : "El número se asigna automáticamente"} onClose={onClose} />
        <div className="px-5 sm:px-7 py-5"><MoldeForm form={form} setForm={setForm} libraries={libraries} canPublish={["admin", "ventas"].includes(user?.role)} /></div>
        <div className="sticky bottom-0 z-20 grid grid-cols-1 sm:grid-cols-2 gap-2 px-5 sm:px-7 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] bg-[var(--m-inset)]/95 backdrop-blur-xl border-t border-[#c5a572]/20">
          <button type="button" onClick={() => save(false)} disabled={!!busy || !form.numero} className="btn-gold min-h-[48px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50" data-testid="btn-new-mold-save">
            {busy === "save" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Guardar molde</button>
          <button type="button" onClick={() => save(true)} disabled={!!busy || !form.numero} className="min-h-[48px] rounded-xl text-sm font-semibold border border-[#c5a572]/50 text-[var(--m-gold)] hover:bg-[#c5a572]/10 flex items-center justify-center gap-2 disabled:opacity-50" data-testid="btn-new-mold-save-another">
            {busy === "again" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Guardar y crear otro</button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
