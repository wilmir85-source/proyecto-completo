import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Gem, Search, X } from "lucide-react";
import { matchesSearch, moldName, moldPhotos } from "@/lib/molds";

const Thumb = ({ m, size = "w-10 h-10" }) => {
  const p = moldPhotos(m)[0];
  return p ? <img src={p} alt="" className={`${size} rounded-lg object-cover shrink-0`} />
    : <span className={`${size} rounded-lg bg-[#c5a572]/10 flex items-center justify-center shrink-0`}><Gem className="w-4 h-4 text-[#c5a572]" /></span>;
};

export const MoldPicker = ({ value, onChange }) => {
  const [molds, setMolds] = useState([]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => { api.get("/molds").then((r) => setMolds(r.data)).catch(() => {}); }, []);
  const hits = useMemo(() => (q.trim() ? molds.filter((m) => matchesSearch(m, q)).slice(0, 8) : []), [molds, q]);
  const sel = molds.find((m) => m.id === value);
  if (sel) return (
    <div className="flex items-center gap-3 rounded-xl border border-[#c5a572]/40 bg-[#c5a572]/5 p-2 pr-1" data-testid="order-mold-selected">
      <Thumb m={sel} />
      <div className="min-w-0 flex-1"><div className="font-mono text-xs text-[#c5a572]">{sel.numero}</div><div className="text-sm text-zinc-100 truncate">{moldName(sel)}</div></div>
      <button type="button" onClick={() => onChange("")} aria-label="Quitar molde" className="w-11 h-11 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white" data-testid="btn-order-mold-clear"><X className="w-4 h-4" /></button>
    </div>
  );
  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#c5a572]" />
      <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Molde asociado (opcional) · número o nombre" className="w-full h-12 rounded-xl border border-zinc-800 bg-zinc-900 pl-9 pr-3 text-base text-zinc-200" data-testid="input-order-mold-search" />
      {open && q.trim() && (
        <div className="absolute z-20 mt-1 w-full max-h-72 overflow-y-auto rounded-xl border border-[#c5a572]/30 bg-zinc-950 shadow-2xl" data-testid="order-mold-results">
          {hits.length ? hits.map((m) => (
            <button type="button" key={m.id} onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(m.id); setQ(""); setOpen(false); }}
              className="w-full flex items-center gap-3 p-2 text-left hover:bg-[#c5a572]/10" data-testid={`order-mold-option-${m.id}`}>
              <Thumb m={m} /><div className="min-w-0"><div className="font-mono text-xs text-[#c5a572]">{m.numero}</div><div className="text-sm text-zinc-200 truncate">{moldName(m)}</div></div>
            </button>
          )) : <div className="p-3 text-sm text-zinc-400">Sin coincidencias</div>}
        </div>
      )}
    </div>
  );
};

export const MoldThumb = Thumb;
