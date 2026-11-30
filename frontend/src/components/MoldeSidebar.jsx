import { useState } from "react";
import { Plus, Camera, Gem, FolderOpen, Trash2, Check, X, Globe, Share2, ExternalLink } from "lucide-react";
import { CATEGORIES, CATEGORY_PLURAL, SUBCATS, ALL_SUBCATS, MOLD_METALS, ESTADOS, QUICK } from "@/lib/molds";

const Title = ({ children }) => <div className="px-3 pt-5 pb-2 text-[10px] uppercase tracking-[0.25em] text-[var(--m-gold)]/80">{children}</div>;
const Item = ({ active, onClick, children, count, testid, extra }) => (
  <div className="group relative">
    <button type="button" onClick={onClick} data-testid={testid}
      className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl px-3 text-left text-[15px] transition-colors ${active ? "bg-[#c5a572]/15 text-[var(--m-gold)] font-semibold" : "text-[var(--m-text)]/85 hover:bg-[#c5a572]/[0.07]"}`}>
      <span className="truncate flex items-center gap-2">{active && <span className="w-1 h-4 rounded-full bg-[#c5a572]" />}{children}</span>
      {count != null && <span className={`text-xs tabular-nums ${extra ? "group-hover:opacity-0" : ""} text-[var(--m-muted)]`}>{count}</span>}
    </button>
    {extra}
  </div>
);
const selCls = "w-full min-h-[44px] rounded-xl border border-[var(--m-border)] bg-[var(--m-inset)] px-3 text-sm text-[var(--m-text)]";

const NewCollection = ({ onCreate }) => {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const save = async () => { if (await onCreate(name)) { setName(""); setOpen(false); } };
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="w-full min-h-[44px] mt-1 rounded-xl border border-dashed border-[#c5a572]/40 text-sm text-[var(--m-gold)] hover:bg-[#c5a572]/10 flex items-center justify-center gap-1.5" data-testid="btn-new-collection"><Plus className="w-4 h-4" /> Nueva colección</button>;
  return (
    <div className="flex gap-1.5 mt-1">
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} placeholder="Nombre" className={selCls} data-testid="input-new-collection" />
      <button type="button" onClick={save} aria-label="Guardar colección" className="w-11 shrink-0 rounded-xl btn-gold flex items-center justify-center" data-testid="btn-save-collection"><Check className="w-4 h-4" /></button>
      <button type="button" onClick={() => setOpen(false)} aria-label="Cancelar" className="w-11 shrink-0 rounded-xl bg-[var(--m-surface-2)] flex items-center justify-center"><X className="w-4 h-4" /></button>
    </div>
  );
};

export const MoldeSidebar = ({ f, setF, counts, libraries, onNew, onScan, onCreateLib, onDeleteLib, onShareCatalog, canPublish }) => {
  const toggle = (k, v) => setF((p) => ({ ...p, [k]: p[k] === v ? "" : v }));
  const subs = f.cat ? SUBCATS[f.cat] : ALL_SUBCATS;
  const dirty = f.cat || f.sub || f.lib || f.metal || f.estado || f.quick || f.from || f.to;
  return (
    <div className="flex flex-col h-full" data-testid="mold-sidebar">
      <div className="p-4 pb-3 border-b border-[#c5a572]/20">
        <div className="flex items-center gap-2.5 mb-4"><span className="nav-icon w-10 h-10 rounded-xl flex items-center justify-center"><Gem className="w-5 h-5" strokeWidth={1.5} /></span>
          <div><div className="font-display text-2xl leading-none text-gold-gradient">Moldes</div><div className="text-xs text-[var(--m-muted)] mt-1">{counts.all} en el catálogo</div></div></div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onNew} className="btn-gold min-h-[44px] rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5" data-testid="btn-sidebar-new-mold"><Plus className="w-4 h-4" /> Nuevo</button>
          <button type="button" onClick={onScan} className="min-h-[44px] rounded-xl text-sm font-semibold border border-[#c5a572]/50 text-[var(--m-gold)] hover:bg-[#c5a572]/10 flex items-center justify-center gap-1.5" data-testid="btn-sidebar-scan"><Camera className="w-4 h-4" /> Escanear</button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-6 scrollbar-thin">
        {canPublish && (
          <div className="mt-4 mx-1 rounded-2xl border border-[#c5a572]/30 bg-[#c5a572]/[0.06] p-3" data-testid="public-catalog-box">
            <button type="button" onClick={() => toggle("quick", "public")} className="w-full flex items-center gap-2 text-left min-h-[40px]" data-testid="filter-public-count">
              <Globe className="w-4 h-4 text-[var(--m-gold)]" /><span className="text-sm flex-1"><b className="text-[var(--m-gold)]">{counts.public}</b> en catálogo público</span>
              {f.quick === "public" && <span className="w-2 h-2 rounded-full bg-[#c5a572]" />}
            </button>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <button type="button" onClick={() => onShareCatalog()} className="min-h-[40px] rounded-xl text-xs font-semibold border border-[#c5a572]/40 text-[var(--m-gold)] hover:bg-[#c5a572]/10 flex items-center justify-center gap-1.5" data-testid="btn-share-catalog"><Share2 className="w-3.5 h-3.5" /> Compartir</button>
              <a href="/catalogo" target="_blank" rel="noreferrer" className="min-h-[40px] rounded-xl text-xs font-semibold bg-[var(--m-surface-2)] text-[var(--m-text)] flex items-center justify-center gap-1.5" data-testid="link-view-catalog"><ExternalLink className="w-3.5 h-3.5" /> Ver</a>
            </div>
          </div>
        )}
        <Title>Categorías</Title>
        <Item active={!f.cat} onClick={() => setF((p) => ({ ...p, cat: "", sub: "" }))} count={counts.all} testid="filter-cat-all">Todos los moldes</Item>
        {CATEGORIES.map((c) => <Item key={c} active={f.cat === c} onClick={() => setF((p) => ({ ...p, cat: p.cat === c ? "" : c, sub: "" }))} count={counts.cat[c] || 0} testid={`filter-cat-${c}`}>{CATEGORY_PLURAL[c]}</Item>)}
        <Title>Subcategorías</Title>
        {subs.map((s) => <Item key={s} active={f.sub === s} onClick={() => toggle("sub", s)} testid={`filter-sub-${s}`}>{s}</Item>)}
        <Title>Colecciones</Title>
        <Item active={f.lib === "none"} onClick={() => toggle("lib", "none")} testid="filter-lib-none">Sin colección</Item>
        {libraries.map((l) => (
          <Item key={l.id} active={f.lib === l.id} onClick={() => toggle("lib", l.id)} count={counts.lib[l.id] || 0} testid={`filter-lib-${l.id}`}
            extra={<span className="absolute right-1 top-1/2 -translate-y-1/2 flex opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
              {canPublish && <button type="button" onClick={() => onShareCatalog(l)} aria-label={`Compartir colección ${l.nombre}`} data-testid={`btn-share-lib-${l.id}`}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--m-gold)] hover:bg-[#c5a572]/10"><Share2 className="w-4 h-4" /></button>}
              <button type="button" onClick={() => onDeleteLib(l)} aria-label={`Borrar colección ${l.nombre}`} data-testid={`btn-delete-lib-${l.id}`}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--m-danger)] hover:bg-red-500/10"><Trash2 className="w-4 h-4" /></button></span>}>
            <FolderOpen className="w-4 h-4 shrink-0 opacity-60" />{l.nombre}
          </Item>
        ))}
        <NewCollection onCreate={onCreateLib} />
        <Title>Filtros rápidos</Title>
        {QUICK.map(([k, l]) => <Item key={k} active={f.quick === k} onClick={() => toggle("quick", k)} testid={`filter-quick-${k}`}>{l}</Item>)}
        <Title>Más filtros</Title>
        <div className="space-y-2 px-1">
          <select value={f.metal} onChange={(e) => setF((p) => ({ ...p, metal: e.target.value }))} className={selCls} aria-label="Metal" data-testid="filter-metal">
            <option value="">Cualquier metal</option>{MOLD_METALS.map((m) => <option key={m} value={m}>{m}</option>)}</select>
          <select value={f.estado} onChange={(e) => setF((p) => ({ ...p, estado: e.target.value }))} className={selCls} aria-label="Estado" data-testid="filter-estado">
            <option value="">Cualquier estado</option>{ESTADOS.map((m) => <option key={m} value={m}>{m}</option>)}</select>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] text-[var(--m-muted)] space-y-1"><span>Desde</span><input type="date" value={f.from} onChange={(e) => setF((p) => ({ ...p, from: e.target.value }))} className={selCls} data-testid="filter-from" /></label>
            <label className="text-[11px] text-[var(--m-muted)] space-y-1"><span>Hasta</span><input type="date" value={f.to} onChange={(e) => setF((p) => ({ ...p, to: e.target.value }))} className={selCls} data-testid="filter-to" /></label>
          </div>
          {dirty && <button type="button" onClick={() => setF((p) => ({ ...p, cat: "", sub: "", lib: "", metal: "", estado: "", quick: "", from: "", to: "" }))} className="w-full min-h-[44px] rounded-xl text-sm text-[var(--m-gold)] hover:bg-[#c5a572]/10" data-testid="btn-clear-filters">Limpiar filtros</button>}
        </div>
      </div>
    </div>
  );
};
