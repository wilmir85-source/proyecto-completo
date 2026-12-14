import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { Search, Gem, Loader2, X } from "lucide-react";
import { PublicMoldModal, ProtectedImg } from "@/components/catalog/PublicMoldModal";
import { matchesSearch, CATEGORY_PLURAL } from "@/lib/molds";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const Card = ({ m, i, onOpen }) => (
  <button type="button" onClick={() => onOpen(m)} style={{ animationDelay: `${Math.min(i, 16) * 45}ms` }} data-testid={`public-mold-${m.id}`}
    className="group text-left animate-in fade-in slide-in-from-bottom-3 duration-700 fill-mode-both">
    <div className="relative aspect-[4/5] overflow-hidden rounded-[22px] bg-[#16130f] border border-white/[0.06] group-hover:border-[#c5a572]/50 transition-colors duration-500">
      {m.fotos[0] ? <ProtectedImg src={m.fotos[0]} alt={m.nombre} className="w-full h-full transition-transform duration-[1200ms] ease-out group-hover:scale-[1.07]" />
        : <div className="w-full h-full flex items-center justify-center bg-[radial-gradient(circle_at_50%_40%,rgba(197,165,114,0.16),transparent_60%)]"><Gem className="w-12 h-12 text-[#c5a572]/50" strokeWidth={1} /></div>}
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
      <span className="absolute bottom-4 left-4 text-xs tracking-[0.2em] uppercase text-[#e8cf9c] opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-[opacity,transform] duration-500">Ver diseño</span>
    </div>
    <div className="pt-3.5 px-1">
      <div className="text-[10px] uppercase tracking-[0.28em] text-[#c5a572]/90">{m.categoria}{m.subcategoria ? ` · ${m.subcategoria}` : ""}</div>
      <div className="font-display text-xl sm:text-2xl leading-tight text-[#f4efe6] mt-1 line-clamp-2">{m.nombre}</div>
    </div>
  </button>
);

export default function CatalogoPublico() {
  const [params] = useSearchParams();
  const col = params.get("c");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [open, setOpen] = useState(null);
  useEffect(() => {
    const root = document.documentElement;
    const was = root.classList.contains("dark");
    root.classList.add("dark");
    return () => root.classList.toggle("dark", was);
  }, []);
  useEffect(() => {
    axios.get(`${API}/public/catalog`, { params: col ? { coleccion: col } : {} })
      .then((r) => setData(r.data)).catch((e) => setError(e.response?.status === 404 ? "Esta colección ya no está disponible." : "No pudimos cargar el catálogo."));
  }, [col]);
  useEffect(() => { document.title = `${data?.coleccion?.nombre || "Catálogo"} · ${data?.negocio || "Mundo de Joyas"}`; }, [data]);
  const cats = useMemo(() => [...new Set((data?.moldes || []).map((m) => m.categoria))], [data]);
  const list = useMemo(() => (data?.moldes || []).filter((m) => (!cat || m.categoria === cat) && matchesSearch(m, q)), [data, cat, q]);

  return (
    <div className="min-h-screen bg-[#0b0a08] text-[#f4efe6] selection:bg-[#c5a572]/30" data-testid="public-catalog">
      <header className="relative overflow-hidden border-b border-[#c5a572]/15">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgba(197,165,114,0.18),transparent_55%)]" />
        <div className="relative max-w-7xl mx-auto px-5 sm:px-10 pt-10 sm:pt-16 pb-10 sm:pb-14">
          <div className="flex items-center gap-3 animate-in fade-in duration-700">
            <img src="/logo.svg" alt="" className="w-11 h-11" draggable={false} />
            <span className="text-xs uppercase tracking-[0.35em] text-[#c5a572]" data-testid="public-business-name">{data?.negocio || "Mundo de Joyas"}</span>
          </div>
          <p className="mt-10 sm:mt-14 text-[11px] uppercase tracking-[0.4em] text-[#f4efe6]/50 animate-in fade-in slide-in-from-bottom-2 duration-700">{data?.coleccion ? "Colección" : "Catálogo de diseños"}</p>
          <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl leading-[0.95] mt-3 max-w-3xl animate-in fade-in slide-in-from-bottom-3 duration-1000" data-testid="public-catalog-title">
            {data?.coleccion?.nombre || <>Joyas hechas <em className="text-[#c5a572] not-italic">a tu medida</em></>}
          </h1>
          <p className="mt-5 max-w-xl text-[#f4efe6]/60 text-base animate-in fade-in duration-1000">Explora nuestros diseños. Elige el que te guste y te enviamos una cotización personalizada, sin compromiso.</p>
        </div>
      </header>

      <div className="sticky top-0 z-30 bg-[#0b0a08]/85 backdrop-blur-xl border-b border-white/[0.05]">
        <div className="max-w-7xl mx-auto px-5 sm:px-10 py-3 flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative md:w-80 shrink-0">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#c5a572]" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar diseño…" className="w-full h-12 rounded-full bg-white/[0.04] border border-white/10 pl-11 pr-10 text-base placeholder:text-[#f4efe6]/35 focus:outline-none focus:border-[#c5a572]" data-testid="public-search" />
            {q && <button type="button" onClick={() => setQ("")} aria-label="Borrar" className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center"><X className="w-4 h-4" /></button>}
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 md:pb-0 -mx-1 px-1 [scrollbar-width:none]">
            {["", ...cats].map((c) => (
              <button key={c || "all"} type="button" onClick={() => setCat(c)} data-testid={`public-cat-${c || "all"}`}
                className={`shrink-0 min-h-[44px] px-5 rounded-full text-sm transition-colors ${cat === c ? "bg-[#c5a572] text-[#1a1208] font-semibold" : "border border-white/10 text-[#f4efe6]/75 hover:border-[#c5a572]/50"}`}>
                {c ? CATEGORY_PLURAL[c] || c : "Todos"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-5 sm:px-10 py-10 sm:py-14">
        {error ? <p className="py-24 text-center text-[#f4efe6]/60" data-testid="public-error">{error}</p>
          : !data ? <div className="py-24 flex justify-center"><Loader2 className="w-7 h-7 animate-spin text-[#c5a572]" /></div>
          : list.length ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 sm:gap-x-7 gap-y-10 sm:gap-y-14" data-testid="public-grid">
              {list.map((m, i) => <Card key={m.id} m={m} i={i} onOpen={setOpen} />)}
            </div>
          ) : <p className="py-24 text-center text-[#f4efe6]/60" data-testid="public-empty">{data.moldes.length ? "No encontramos diseños con esa búsqueda." : "Muy pronto publicaremos nuevos diseños."}</p>}
      </main>

      <footer className="border-t border-white/[0.06] py-10 text-center text-xs tracking-[0.25em] uppercase text-[#f4efe6]/35">{data?.negocio || "Mundo de Joyas"} · Joyería artesanal</footer>
      {open && <PublicMoldModal mold={open} whatsapp={data?.whatsapp} negocio={data?.negocio} onClose={() => setOpen(null)} />}
    </div>
  );
}
