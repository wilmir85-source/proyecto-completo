import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Search, FolderOpen } from "lucide-react";

const q2 = (n) => `Q${Number(n || 0).toLocaleString("es", { minimumFractionDigits: 2 })}`;

export const SavedProformas = ({ onOpen, currentId }) => {
  const [list, setList] = useState([]);
  const [q, setQ] = useState("");
  useEffect(() => { api.get("/proformas").then((r) => setList(r.data)).catch(() => {}); }, []);
  const shown = useMemo(() => list.filter((p) => `${p.folio} ${p.cliente?.nombre}`.toLowerCase().includes(q.toLowerCase())).slice(0, 30), [list, q]);
  if (!list.length) return null;
  return (
    <section className="mt-10 space-y-3" data-testid="saved-proformas">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm uppercase tracking-widest text-zinc-400 font-bold">Proformas guardadas ({list.length})</h2>
        <div className="relative w-full sm:w-64"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#c5a572]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar folio o cliente" className="w-full min-h-[44px] rounded-xl bg-zinc-900 border border-zinc-800 pl-9 pr-3 text-base outline-none focus:border-[#c5a572]/50" data-testid="input-search-proformas" /></div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {shown.map((p) => (
          <button type="button" key={p.id} onClick={() => onOpen(p)} data-testid={`saved-proforma-${p.id}`}
            className={`text-left rounded-2xl border bg-zinc-900 p-4 flex items-center gap-3 hover:border-[#c5a572]/60 ${p.id === currentId ? "border-[#c5a572]" : "border-zinc-800"}`}>
            <div className="min-w-0 flex-1">
              <div className="font-mono text-sm font-bold text-[#c5a572]">{p.folio}</div>
              <div className="text-base text-zinc-100 truncate">{p.cliente?.nombre}</div>
              <div className="text-xs text-zinc-400">{p.created_at ? new Date(p.created_at).toLocaleDateString("es-GT") : ""} · {q2(p.total_general)}</div>
            </div>
            <span className="w-11 h-11 rounded-xl border border-zinc-700 flex items-center justify-center shrink-0" aria-hidden><FolderOpen className="w-5 h-5" /></span>
          </button>
        ))}
      </div>
      <p className="text-xs text-zinc-500">Toca una proforma para abrirla y volver a descargarla o enviarla.</p>
    </section>
  );
};
