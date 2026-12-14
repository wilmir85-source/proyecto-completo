import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Camera, Image as ImageIcon, Trash2, Sparkles, Loader2, Star, X, Gem, Globe } from "lucide-react";
import { CATEGORIES, SUBCATS, MOLD_METALS, ESTADOS, uploadMoldPhoto } from "@/lib/molds";

export const fieldCls = "w-full min-h-[48px] rounded-xl border border-[var(--m-border)] bg-[var(--m-inset)] px-3 py-2.5 text-base text-[var(--m-text)] placeholder:text-[var(--m-muted)]/70 focus:outline-none focus:border-[#c5a572] focus:ring-2 focus:ring-[#c5a572]/20 transition-colors";
const photoBtn = "flex items-center justify-center gap-2 min-h-[48px] rounded-xl border border-dashed border-[#c5a572]/50 text-sm font-medium text-[var(--m-gold)] cursor-pointer hover:bg-[#c5a572]/10 active:scale-[0.98] transition-[background-color,transform]";

export const Section = ({ n, title, children }) => (
  <fieldset className="space-y-3 border-t border-[#c5a572]/20 pt-4">
    <legend className="pr-2 text-[11px] uppercase tracking-[0.22em] text-[var(--m-gold)]"><span className="font-mono opacity-60 mr-1.5">0{n}</span>{title}</legend>
    {children}
  </fieldset>
);
export const Field = ({ label, children, className = "" }) => (
  <label className={`block space-y-1.5 ${className}`}><span className="text-xs font-medium text-[var(--m-muted)]">{label}</span>{children}</label>
);

const Photos = ({ form, set }) => {
  const [busy, setBusy] = useState(false);
  const all = [form.foto_url, ...form.fotos].filter(Boolean);
  const [sel, setSel] = useState(0);
  const main = all[Math.min(sel, all.length - 1)];
  const add = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    if (!files.length) return;
    setBusy(true);
    try {
      const urls = [];
      for (const f of files) { const u = await uploadMoldPhoto(api, f); if (u) urls.push(u); }
      const list = [...all, ...urls];
      set({ foto_url: list[0] || "", fotos: list.slice(1) });
      toast.success(urls.length > 1 ? `${urls.length} fotos subidas` : "Foto subida");
    } catch { toast.error("Error al subir la foto"); }
    setBusy(false);
  };
  const remove = () => {
    const list = all.filter((u) => u !== main);
    set({ foto_url: list[0] || "", fotos: list.slice(1) });
    setSel(0);
  };
  return (
    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3" data-testid="mold-photos">
      <div className="sm:col-span-3 relative aspect-square sm:aspect-auto sm:h-[300px] rounded-2xl overflow-hidden border border-[#c5a572]/25 bg-[var(--m-inset)]">
        {main ? <img src={main} alt="Foto principal del molde" className="w-full h-full object-cover" data-testid="mold-main-photo" />
          : <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[var(--m-muted)]"><Gem className="w-10 h-10 text-[#c5a572]/50" strokeWidth={1.2} /><span className="text-sm">Sin foto</span></div>}
        {busy && <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-white text-sm gap-2"><Loader2 className="w-5 h-5 animate-spin" /> Subiendo…</div>}
      </div>
      <div className="sm:col-span-2 flex flex-col gap-2 min-w-0">
        <div className="flex sm:grid sm:grid-cols-2 gap-2 overflow-x-auto pb-1" data-testid="mold-photo-thumbs">
          {all.map((u, i) => (
            <button type="button" key={u} onClick={() => setSel(i)} data-testid={`mold-photo-thumb-${i}`}
              className={`shrink-0 w-16 h-16 sm:w-auto sm:h-auto sm:aspect-square rounded-xl overflow-hidden border-2 transition-colors ${u === main ? "border-[#c5a572]" : "border-transparent opacity-70 hover:opacity-100"}`}>
              <img src={u} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
        <label className={photoBtn} data-testid="btn-mold-photo-camera"><Camera className="w-4 h-4" /> Tomar foto
          <input type="file" accept="image/*" capture="environment" className="hidden" onChange={add} disabled={busy} data-testid="input-mold-photo-camera" /></label>
        <label className={photoBtn} data-testid="btn-mold-photo-gallery"><ImageIcon className="w-4 h-4" /> Elegir de galería
          <input type="file" accept="image/*" multiple className="hidden" onChange={add} disabled={busy} data-testid="input-mold-photo-gallery" /></label>
        {main && <button type="button" onClick={remove} className="min-h-[44px] rounded-xl text-sm text-[var(--m-danger)] hover:bg-red-500/10 flex items-center justify-center gap-2" data-testid="btn-mold-photo-delete"><Trash2 className="w-4 h-4" /> Eliminar foto</button>}
      </div>
    </div>
  );
};

const Tags = ({ tags, onChange }) => {
  const [v, setV] = useState("");
  const add = () => { const t = v.trim().replace(/,$/, ""); if (t && !tags.includes(t)) onChange([...tags, t]); setV(""); };
  return (
    <div className={`${fieldCls} flex flex-wrap items-center gap-1.5`} data-testid="mold-tags">
      {tags.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-full bg-[#c5a572]/15 text-[var(--m-gold)] text-xs px-2.5 py-1">
          {t}<button type="button" aria-label={`Quitar ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))} data-testid={`btn-remove-tag-${t}`}><X className="w-3 h-3" /></button>
        </span>
      ))}
      <input value={v} onChange={(e) => setV(e.target.value)} onBlur={add} placeholder={tags.length ? "" : "popular, rápido… (Enter para agregar)"}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } else if (e.key === "Backspace" && !v && tags.length) onChange(tags.slice(0, -1)); }}
        className="flex-1 min-w-[120px] bg-transparent outline-none text-base" data-testid="input-mold-tag" />
    </div>
  );
};

const ImproveBtn = ({ form, set }) => {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const { data } = await api.post("/molds/improve-description", { texto: form.descripcion, nombre: form.nombre });
      set({ descripcion: data.texto });
      toast.success("Descripción mejorada");
    } catch (e) { toast.error(e.response?.data?.detail || "No se pudo mejorar el texto"); }
    setBusy(false);
  };
  return (
    <button type="button" onClick={run} disabled={busy || !form.descripcion?.trim()} data-testid="btn-mold-improve-ai"
      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full text-xs font-semibold text-[var(--m-gold)] border border-[#c5a572]/40 hover:bg-[#c5a572]/10 disabled:opacity-40 transition-colors">
      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />} Mejorar con IA
    </button>
  );
};

export const MoldeForm = ({ form, setForm, libraries, canPublish = false }) => {
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const on = (k) => (e) => set({ [k]: e.target.value });
  const subs = SUBCATS[form.categoria] || [];
  return (
    <div className="space-y-5">
      <Section n={1} title="Fotos"><Photos form={form} set={set} /></Section>
      <Section n={2} title="Información básica">
        <Field label="Número de molde (automático)">
          <div className="min-h-[48px] flex items-center rounded-xl border border-[#c5a572]/30 bg-[#c5a572]/5 px-3 font-mono font-bold tracking-wider text-[var(--m-gold)]" data-testid="mold-number">{form.numero || "…"}</div>
        </Field>
        <Field label="Nombre del molde"><input value={form.nombre} onChange={on("nombre")} placeholder="Ej. Anillo de graduación para dama" className={fieldCls} data-testid="input-mold-nombre" /></Field>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-[var(--m-muted)]">Descripción</span><ImproveBtn form={form} set={set} /></div>
          <textarea rows={3} value={form.descripcion} onChange={on("descripcion")} placeholder="Ej. Banda clásica de 4mm lista para engaste de piedra central" className={`${fieldCls} resize-y`} data-testid="input-mold-descripcion" />
        </div>
      </Section>
      <Section n={3} title="Clasificación">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Categoría"><select value={form.categoria} onChange={(e) => set({ categoria: e.target.value, subcategoria: "" })} className={fieldCls} data-testid="select-mold-categoria">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
          <Field label="Subcategoría"><select value={form.subcategoria} onChange={on("subcategoria")} className={fieldCls} data-testid="select-mold-subcategoria">
            <option value="">Sin subcategoría</option>{subs.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
          <Field label="Colección"><select value={form.libreria_id} onChange={on("libreria_id")} className={fieldCls} data-testid="select-mold-coleccion">
            <option value="">Sin colección</option>{libraries.map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}</select></Field>
        </div>
      </Section>
      <Section n={4} title="Especificaciones técnicas">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Metal recomendado"><select value={form.metal} onChange={on("metal")} className={fieldCls} data-testid="select-mold-metal">
            <option value="">Sin definir</option>{MOLD_METALS.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
          <Field label="Talla / medida"><input value={form.talla} onChange={on("talla")} placeholder="Ej. Talla 7, 17mm, 45cm" className={fieldCls} data-testid="input-mold-talla" /></Field>
          <Field label="Peso aproximado (g)"><input type="number" step="0.01" min="0" inputMode="decimal" value={form.peso} onChange={on("peso")} placeholder="Ej. 3.5" className={fieldCls} data-testid="input-mold-peso" /></Field>
          <Field label="Cantidad de piedras"><input type="number" min="0" inputMode="numeric" value={form.cantidad_piedras} onChange={on("cantidad_piedras")} placeholder="Ej. 1" className={fieldCls} data-testid="input-mold-cantidad-piedras" /></Field>
          <Field label="Tipo de piedra" className="sm:col-span-2"><input value={form.tipo_piedra} onChange={on("tipo_piedra")} placeholder="Ej. Circón redondo 5mm" className={fieldCls} data-testid="input-mold-tipo-piedra" /></Field>
        </div>
      </Section>
      <Section n={5} title="Etiquetas y estado">
        <Field label="Etiquetas"><Tags tags={form.tags} onChange={(tags) => set({ tags })} /></Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <Field label="Estado"><select value={form.estado} onChange={(e) => set({ estado: e.target.value, ...(e.target.value !== "Activo" && { mostrar_en_catalogo: false }) })} className={fieldCls} data-testid="select-mold-estado">
            {ESTADOS.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
          <label className="min-h-[48px] flex items-center justify-between gap-3 rounded-xl border border-[var(--m-border)] bg-[var(--m-inset)] px-3 cursor-pointer">
            <span className="flex items-center gap-2 text-sm"><Star className={`w-4 h-4 ${form.favorito ? "fill-[#c5a572] text-[#c5a572]" : "text-[var(--m-muted)]"}`} /> Favorito</span>
            <Switch checked={!!form.favorito} onCheckedChange={(favorito) => set({ favorito })} className="data-[state=checked]:bg-[#c5a572]" data-testid="switch-mold-favorito" />
          </label>
        </div>
        {canPublish && (
          <label className={`min-h-[56px] flex items-center justify-between gap-3 rounded-xl border px-3 py-2 cursor-pointer transition-colors ${form.mostrar_en_catalogo ? "border-[#c5a572]/60 bg-[#c5a572]/10" : "border-[var(--m-border)] bg-[var(--m-inset)]"}`} data-testid="mold-public-toggle-row">
            <span className="flex items-start gap-2 text-sm"><Globe className="w-4 h-4 mt-0.5 text-[var(--m-gold)]" /><span>Mostrar en catálogo público
              <span className="block text-xs text-[var(--m-muted)]">{form.estado === "Activo" ? "Los clientes verán la foto, el nombre y la categoría" : "Solo los moldes activos pueden publicarse"}</span></span></span>
            <Switch checked={!!form.mostrar_en_catalogo} disabled={form.estado !== "Activo"} onCheckedChange={(v) => set({ mostrar_en_catalogo: v })} className="data-[state=checked]:bg-[#c5a572]" data-testid="switch-mold-public" />
          </label>
        )}
      </Section>
    </div>
  );
};
