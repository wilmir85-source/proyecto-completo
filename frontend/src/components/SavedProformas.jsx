import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Search, Download, FolderOpen } from "lucide-react";
import { buildProformaPdf, money } from "@/lib/proformaPdf";
import { savePdf } from "@/lib/pdfShare";

export const SavedProformas = ({ onOpen, currentId }) => {
  const [list, setList] = useState([]);
  const [q, setQ] = useState("");
  useEffect(() => { api.get("/proformas").then((r) => setList(r.data)).catch(() => {}); }, []);
  const shown = useMemo(() => list.filter((p) => `${p.numero_proforma} ${p.cliente?.nombre}`.toLowerCase().includes(q.toLowerCase())).slice(0, 30), [list, q]);
  const download = async (p) => {
    try { savePdf(await buildProformaPdf({ numero: p.numero_proforma, fecha: p.fecha_creacion, vigencia: p.fecha_vigencia, cliente: p.cliente, items: p.items }), `${p.numero_proforma}.pdf`); }
    catch { toast.error("No se pudo generar el PDF"); }
  };
  if (!list.length) return null;
  return (
    <section className="mt-10 space-y-3" data-testid="saved-proformas">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xs uppercase tracking-[0.22em] text-[var(--m-gold)]">Proformas guardadas ({list.length})</h2>
        <div className="relative w-full sm:w-64"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--m-gold)]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar número o cliente" className="w-full min-h-[44px] rounded-xl border border-[var(--m-border)] bg-[var(--m-inset)] pl-9 pr-3 text-base text-[var(--m-text)]" data-testid="input-search-proformas" /></div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {shown.map((p) => (
          <div key={p.id} className={`rounded-2xl border bg-[var(--m-surface)] p-4 flex items-center gap-3 ${p.id === currentId ? "border-[#c5a572]" : "border-[var(--m-border)]"}`} data-testid={`saved-proforma-${p.id}`}>
            <div className="min-w-0 flex-1">
              <div className="font-mono text-sm font-bold text-[var(--m-gold)]">{p.numero_proforma}</div>
              <div className="text-base text-[var(--m-text)] truncate">{p.cliente?.nombre}</div>
              <div className="text-xs text-[var(--m-muted)]">{new Date(p.fecha_creacion).toLocaleDateString("es-GT")} · {money(p.total_general)}</div>
            </div>
            <button type="button" onClick={() => onOpen(p)} aria-label="Abrir" className="w-11 h-11 rounded-xl border border-[var(--m-border)] flex items-center justify-center" data-testid={`btn-open-proforma-${p.id}`}><FolderOpen className="w-5 h-5" /></button>
            <button type="button" onClick={() => download(p)} aria-label="Descargar PDF" className="w-11 h-11 rounded-xl btn-gold flex items-center justify-center" data-testid={`btn-download-saved-${p.id}`}><Download className="w-5 h-5" /></button>
          </div>
        ))}
      </div>
    </section>
  );
};
