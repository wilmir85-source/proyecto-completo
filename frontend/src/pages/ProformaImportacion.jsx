import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Plus, Trash2, Eye, X, Package, Plane } from "lucide-react";
import { totals, money, conditionsText, deliveryOf } from "@/lib/proformaPdf";
import { ProformaPDF } from "@/components/ProformaPDF";
import { SavedProformas } from "@/components/SavedProformas";

const field = "w-full min-h-[48px] rounded-xl border border-[var(--m-border)] bg-[var(--m-inset)] px-3 text-base text-[var(--m-text)] placeholder:text-[var(--m-muted)]/70 focus:outline-none focus:border-[#c5a572] focus:ring-2 focus:ring-[#c5a572]/20 transition-colors";
const DRAFT_KEY = "proforma_borrador";
const newItem = () => ({ key: Math.random().toString(36).slice(2), nombre: "", descripcion: "", precio_q: "", tipo: "stock", tiempo_entrega: "" });
const L = ({ t, children }) => <label className="block space-y-1.5"><span className="text-xs font-medium text-[var(--m-muted)]">{t}</span>{children}</label>;

const MachineCard = ({ it, i, onChange, onRemove, canRemove }) => {
  const set = (k) => (e) => onChange({ ...it, [k]: e.target.value });
  const Opt = ({ v, icon: I, label }) => (
    <button type="button" onClick={() => onChange({ ...it, tipo: v })} data-testid={`item-${i}-tipo-${v}`}
      className={`flex-1 min-h-[44px] rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors ${it.tipo === v ? "btn-gold" : "text-[var(--m-muted)] hover:text-[var(--m-text)]"}`}>
      <I className="w-4 h-4" /> {label}</button>
  );
  return (
    <div className="rounded-2xl border border-[var(--m-border)] bg-[var(--m-surface)] p-4 space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300" data-testid={`machine-card-${i}`}>
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs font-bold tracking-widest text-[var(--m-gold)]">MÁQUINA {String(i + 1).padStart(2, "0")}</span>
        {canRemove && <button type="button" onClick={onRemove} aria-label="Quitar máquina" className="w-10 h-10 rounded-lg flex items-center justify-center text-[var(--m-danger)] hover:bg-red-500/10" data-testid={`item-${i}-remove`}><Trash2 className="w-4 h-4" /></button>}
      </div>
      <L t="Nombre de la máquina"><input className={field} value={it.nombre} onChange={set("nombre")} placeholder="Ej. Fundidora al vacío" data-testid={`item-${i}-nombre`} /></L>
      <L t="Descripción breve"><input className={field} value={it.descripcion} onChange={set("descripcion")} placeholder="Ej. 2 kg, 220V" data-testid={`item-${i}-descripcion`} /></L>
      <L t="Precio (Q)"><input className={field} type="number" min="0" step="0.01" inputMode="decimal" value={it.precio_q} onChange={set("precio_q")} placeholder="0.00" data-testid={`item-${i}-precio`} /></L>
      <div className="flex gap-1 p-1 rounded-xl bg-[var(--m-inset)] border border-[var(--m-border)]">
        <Opt v="stock" icon={Package} label="Disponible (Stock)" /><Opt v="importacion" icon={Plane} label="Importación" />
      </div>
      {it.tipo === "importacion" && <L t="Tiempo de entrega"><input className={field} value={it.tiempo_entrega} onChange={set("tiempo_entrega")} placeholder="Ej. 12-20 días" data-testid={`item-${i}-tiempo`} /></L>}
    </div>
  );
};

const Totals = ({ t }) => (
  <div className="rounded-2xl border border-[#c5a572]/40 bg-[var(--m-surface)] p-4 space-y-2" data-testid="proforma-totals">
    <div className="flex justify-between text-sm text-[var(--m-muted)]"><span>Subtotal</span><span data-testid="total-subtotal">{money(t.subtotal)}</span></div>
    <div className="flex justify-between items-baseline border-t border-[var(--m-border)] pt-2"><span className="font-semibold">TOTAL GENERAL</span><span className="text-2xl font-bold text-[var(--m-gold)]" data-testid="total-general">{money(t.total)}</span></div>
    <div className="flex justify-between text-sm"><span>ANTICIPO 50%</span><span className="font-semibold" data-testid="total-anticipo">{money(t.anticipo)}</span></div>
    <div className="flex justify-between text-sm"><span>SALDO A PAGAR</span><span className="font-semibold" data-testid="total-saldo">{money(t.saldo)}</span></div>
  </div>
);

const Preview = ({ data, onClose, ensureSaved }) => {
  const t = totals(data.items);
  return (
    <div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-6" onClick={onClose} data-testid="proforma-preview">
      <div className="w-full sm:max-w-3xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white text-stone-900 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 flex justify-between items-center gap-2 px-5 py-3 bg-white/95 backdrop-blur border-b border-stone-200">
          <span className="text-sm font-semibold text-stone-500">Vista previa del PDF</span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} aria-label="Cerrar" className="w-11 h-11 rounded-full bg-stone-100 flex items-center justify-center" data-testid="btn-preview-close"><X className="w-5 h-5" /></button>
          </div>
        </div>
        <div className="p-5 sm:p-10 space-y-6 text-sm">
          <div className="flex justify-between gap-4 border-b-2 border-[#b08033] pb-4">
            <div className="flex items-center gap-3"><img src="/logo.svg" alt="Mundo de Joyas" className="w-14 h-14" /><div><div className="font-bold text-lg sm:text-xl">MUNDO DE JOYAS</div><div className="text-xs text-stone-500">Proforma de maquinaria</div></div></div>
            <div className="text-right"><div className="font-bold text-[#b08033]">{data.numero}</div><div className="text-xs text-stone-500">{new Date(data.fecha).toLocaleDateString("es-GT")}</div><div className="text-xs text-stone-500" data-testid="preview-vigencia">Válida hasta: {new Date(data.vigencia).toLocaleDateString("es-GT")}</div></div>
          </div>
          <div><div className="font-bold">Cliente</div><div>{data.cliente.nombre || "—"}</div>{data.cliente.telefono && <div>Tel: {data.cliente.telefono}</div>}{data.cliente.direccion && <div>Dirección: {data.cliente.direccion}</div>}</div>
          <div className="overflow-x-auto"><table className="w-full border-collapse text-xs sm:text-sm">
            <thead><tr className="bg-stone-900 text-[#f0d391] text-left">{["#", "Máquina", "Descripción", "Entrega", "Precio"].map((h) => <th key={h} className={`p-2 font-semibold ${h === "Descripción" ? "hidden sm:table-cell" : ""}`}>{h}</th>)}</tr></thead>
            <tbody>{data.items.map((i, k) => <tr key={i.key} className="border-b border-stone-200"><td className="p-2">{k + 1}</td><td className="p-2">{i.nombre}<div className="sm:hidden text-stone-500">{i.descripcion}</div></td><td className="p-2 hidden sm:table-cell">{i.descripcion}</td><td className="p-2">{deliveryOf(i)}</td><td className="p-2 text-right whitespace-nowrap">{money(i.precio_q)}</td></tr>)}</tbody>
            <tfoot className="font-bold bg-amber-50">{[["TOTAL GENERAL", t.total], ["ANTICIPO 50%", t.anticipo], ["SALDO A PAGAR", t.saldo]].map(([l, v]) => <tr key={l}><td colSpan={3} className="p-2 text-right sm:hidden">{l}</td><td colSpan={4} className="p-2 text-right hidden sm:table-cell">{l}</td><td className="p-2 text-right whitespace-nowrap">{money(v)}</td></tr>)}</tfoot>
          </table></div>
          <div><div className="font-bold">Condiciones</div>{conditionsText(data.items).map((l) => <p key={l}>{l}</p>)}</div>
        </div>
        <div className="sticky bottom-0 bg-white/95 backdrop-blur border-t border-stone-200 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"><ProformaPDF ensureSaved={ensureSaved} /></div>
      </div>
    </div>
  );
};

export default function ProformaImportacion() {
  const [numero, setNumero] = useState("PROF-…");
  const draft = useMemo(() => { try { return JSON.parse(localStorage.getItem(DRAFT_KEY)) || {}; } catch { return {}; } }, []);
  const [cliente, setCliente] = useState(draft.cliente || { nombre: "", telefono: "", direccion: "" });
  const [items, setItems] = useState(draft.items?.length ? draft.items : [newItem()]);
  const [vigencia, setVigencia] = useState(draft.vigencia || 15);
  const [listKey, setListKey] = useState(0);
  const [saved, setSaved] = useState(draft.saved || null);
  const [preview, setPreview] = useState(false);
  const loadNext = () => api.get("/proformas/siguiente").then((r) => setNumero(r.data.numero_proforma)).catch(() => {});
  useEffect(() => { if (draft.saved) setNumero(draft.saved.numero_proforma); else loadNext(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { localStorage.setItem(DRAFT_KEY, JSON.stringify({ cliente, items, vigencia, saved })); }, [cliente, items, vigencia, saved]);
  const t = useMemo(() => totals(items), [items]);
  const edit = (fn) => { fn(); setSaved(null); };
  const valid = () => {
    if (!cliente.nombre.trim()) return "Escribe el nombre del cliente";
    if (items.some((i) => !i.nombre.trim())) return "Cada máquina necesita un nombre";
    if (items.some((i) => i.precio_q === "" || parseFloat(i.precio_q) < 0)) return "Revisa los precios";
    const v = parseInt(vigencia, 10);
    if (!(v >= 1 && v <= 365)) return "La vigencia debe ser entre 1 y 365 días";
    return "";
  };
  const ensureSaved = async () => {
    if (saved) return saved;
    const err = valid();
    if (err) { toast.error(err); return null; }
    const { data } = await api.post("/proformas", { cliente, vigencia_dias: parseInt(vigencia, 10) || 15, items: items.map(({ key, ...i }) => ({ ...i, precio_q: parseFloat(i.precio_q) })) });
    setSaved(data); setNumero(data.numero_proforma); setListKey((k) => k + 1);
    toast.success(`Proforma ${data.numero_proforma} guardada`);
    return data;
  };
  const open = (p) => {
    setCliente(p.cliente); setVigencia(p.vigencia_dias || 15); setNumero(p.numero_proforma);
    setItems(p.items.map((i) => ({ ...newItem(), ...i, precio_q: String(i.precio_q) }))); setSaved(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const reset = () => { setCliente({ nombre: "", telefono: "", direccion: "" }); setItems([newItem()]); setVigencia(15); setSaved(null); loadNext(); };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 pb-44 lg:pb-12 text-[var(--m-text)]" data-testid="proforma-page">
      <header className="rounded-3xl border border-[#c5a572]/30 bg-[var(--m-surface)] p-5 sm:p-7 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3"><img src="/logo.svg" alt="Mundo de Joyas" className="w-14 h-14 sm:w-16 sm:h-16" />
          <div><div className="font-display text-2xl sm:text-3xl text-gold-gradient leading-none">Mundo de Joyas</div><div className="text-sm text-[var(--m-muted)] mt-1">Proforma de importación</div></div></div>
        <div className="text-right"><div className="text-[11px] uppercase tracking-widest text-[var(--m-muted)]">N.º de proforma</div><div className="font-mono text-lg font-bold text-[var(--m-gold)]" data-testid="proforma-number">{numero}</div>
          {saved && <button type="button" onClick={reset} className="text-xs underline text-[var(--m-gold)]" data-testid="btn-new-proforma">Nueva proforma</button>}</div>
      </header>

      <section className="mt-6 space-y-3">
        <h2 className="text-xs uppercase tracking-[0.22em] text-[var(--m-gold)]">Datos del cliente</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[["nombre", "Nombre", "Nombre completo"], ["telefono", "Teléfono", "Ej. 5555 1234"], ["direccion", "Dirección", "Ciudad, zona…"]].map(([k, l, ph]) => (
            <L key={k} t={l}><input className={field} value={cliente[k]} placeholder={ph} type={k === "telefono" ? "tel" : "text"} onChange={(e) => edit(() => setCliente((c) => ({ ...c, [k]: e.target.value })))} data-testid={`input-cliente-${k}`} /></L>
          ))}
          <L t="Vigencia (días)"><input className={field} type="number" min="1" max="365" inputMode="numeric" value={vigencia} onChange={(e) => edit(() => setVigencia(e.target.value))} data-testid="input-vigencia" /></L>
        </div>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-xs uppercase tracking-[0.22em] text-[var(--m-gold)]">Máquinas</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((it, i) => <MachineCard key={it.key} it={it} i={i} canRemove={items.length > 1}
            onChange={(v) => edit(() => setItems((l) => l.map((x) => (x.key === it.key ? v : x))))} onRemove={() => edit(() => setItems((l) => l.filter((x) => x.key !== it.key)))} />)}
        </div>
        <button type="button" onClick={() => edit(() => setItems((l) => [...l, newItem()]))} className="w-full min-h-[56px] rounded-2xl border-2 border-dashed border-[#c5a572]/50 text-[var(--m-gold)] font-semibold flex items-center justify-center gap-2 hover:bg-[#c5a572]/10 transition-colors" data-testid="btn-add-machine"><Plus className="w-5 h-5" /> Agregar otra máquina</button>
      </section>

      <section className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        <Totals t={t} />
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-3">
          <button type="button" onClick={() => { const e = valid(); e ? toast.error(e) : setPreview(true); }} className="min-h-[56px] rounded-2xl border border-[#c5a572]/50 text-[var(--m-gold)] font-semibold flex items-center justify-center gap-2 hover:bg-[#c5a572]/10" data-testid="btn-preview"><Eye className="w-5 h-5" /> Previsualizar</button>
          <ProformaPDF ensureSaved={ensureSaved} className="sm:col-span-2 md:col-span-1 !grid-cols-1 sm:!grid-cols-2 md:!grid-cols-1 xl:!grid-cols-2" />
        </div>
      </section>

      <SavedProformas key={listKey} onOpen={open} currentId={saved?.id} />

      {preview && <Preview data={{ numero: saved?.numero_proforma || numero, fecha: saved?.fecha_creacion || new Date().toISOString(), vigencia: saved?.fecha_vigencia || new Date(Date.now() + (parseInt(vigencia, 10) || 15) * 864e5).toISOString(), cliente, items }} onClose={() => setPreview(false)} ensureSaved={ensureSaved} />}
    </div>
  );
}
