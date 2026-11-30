import { useEffect, useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Camera, Images } from "lucide-react";
import { DialogBar } from "@/components/MoldeDetail";
import { fieldCls } from "@/components/MoldeForm";

const NEW = "__new__";

// Paso previo al OCR: elegir la colección destino. Solo devuelve { libId, newName, multiple }.
export const ScanCollectionDialog = ({ open, onClose, libraries, defaultLib = "", onContinue }) => {
  const [lib, setLib] = useState(defaultLib);
  const [name, setName] = useState("");
  useEffect(() => { if (open) { setLib(defaultLib); setName(""); } }, [open, defaultLib]);
  const go = (multiple) => {
    if (lib === NEW && !name.trim()) return;
    onContinue({ libId: lib === NEW ? null : lib || null, newName: lib === NEW ? name.trim() : "", multiple });
  };
  const btn = "min-h-[52px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40";
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="z-[110] w-[calc(100vw-1.5rem)] max-w-md rounded-3xl p-0 bg-[var(--m-inset)] border border-[#c5a572]/40 [&>button.absolute]:hidden" data-testid="scan-collection-dialog">
        <DialogBar title="¿A qué colección van estos moldes?" sub="Después tomas la foto del listado como siempre" onClose={onClose} />
        <div className="px-5 py-5 space-y-3">
          <select value={lib} onChange={(e) => setLib(e.target.value)} className={fieldCls} aria-label="Colección" data-testid="select-scan-collection">
            <option value="">Sin colección (solo en "Todos")</option>
            {libraries.map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}
            <option value={NEW}>+ Crear nueva colección</option>
          </select>
          {lib === NEW && <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre de la nueva colección" className={fieldCls} data-testid="input-scan-new-collection" />}
          <div className="grid grid-cols-2 gap-2 pt-2">
            <button type="button" onClick={() => go(false)} disabled={lib === NEW && !name.trim()} className={`${btn} btn-gold`} data-testid="btn-scan-continue-single"><Camera className="w-4 h-4" /> 1 hoja</button>
            <button type="button" onClick={() => go(true)} disabled={lib === NEW && !name.trim()} className={`${btn} border border-[#c5a572]/50 text-[var(--m-gold)] hover:bg-[#c5a572]/10`} data-testid="btn-scan-continue-multi"><Images className="w-4 h-4" /> Varias hojas</button>
          </div>
          <button type="button" onClick={onClose} className="w-full min-h-[44px] rounded-xl text-sm text-[var(--m-muted)] hover:bg-[var(--m-surface-2)]" data-testid="btn-scan-cancel">Cancelar</button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
