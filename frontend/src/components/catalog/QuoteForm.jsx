import { useState } from "react";
import axios from "axios";
import { Loader2, CheckCircle2, X } from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const input = "w-full min-h-[50px] rounded-xl bg-white/[0.04] border border-white/10 px-4 text-base text-[#f4efe6] placeholder:text-[#f4efe6]/35 focus:outline-none focus:border-[#c5a572] focus:ring-2 focus:ring-[#c5a572]/20 transition-colors";
const Lbl = ({ t, req, children }) => (
  <label className="block space-y-1.5"><span className="text-xs tracking-wide text-[#f4efe6]/60">{t}{req && <span className="text-[#c5a572]"> *</span>}</span>{children}</label>
);

export const QuoteForm = ({ mold, onClose }) => {
  const [f, setF] = useState({ nombre: "", telefono: "", email: "", talla: "", notas: "", website: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const on = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (f.nombre.trim().length < 2) return setErr("Escribe tu nombre completo");
    if (f.telefono.replace(/\D/g, "").length < 6) return setErr("Escribe un teléfono válido");
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) return setErr("El correo no parece válido");
    setBusy(true);
    try { await axios.post(`${API}/solicitudes-catalogo`, { ...f, molde_id: mold.id }); setDone(true); }
    catch (e2) { setErr(e2.response?.data?.detail?.[0]?.msg || e2.response?.data?.detail || "No se pudo enviar. Intenta de nuevo."); }
    setBusy(false);
  };
  if (done) return (
    <div className="text-center py-10 px-4 animate-in fade-in zoom-in-95 duration-500" data-testid="quote-success">
      <CheckCircle2 className="w-14 h-14 mx-auto text-[#c5a572]" strokeWidth={1.2} />
      <h3 className="font-display text-3xl mt-4 text-[#f4efe6]">Gracias, {f.nombre.split(" ")[0]}</h3>
      <p className="mt-2 text-[#f4efe6]/70">Nos pondremos en contacto contigo pronto.</p>
      <button type="button" onClick={onClose} className="mt-8 min-h-[48px] px-8 rounded-full border border-[#c5a572]/50 text-[#e8cf9c] hover:bg-[#c5a572]/10" data-testid="btn-quote-done">Seguir explorando</button>
    </div>
  );
  return (
    <form onSubmit={submit} className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300" data-testid="quote-form" noValidate>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-[0.3em] text-[#c5a572]">Solicitar cotización</div>
          <div className="font-display text-2xl text-[#f4efe6] mt-1" data-testid="quote-mold-name">{mold.nombre}</div>
          <div className="text-xs text-[#f4efe6]/50">{mold.categoria}{mold.subcategoria ? ` · ${mold.subcategoria}` : ""}</div>
        </div>
        <button type="button" onClick={onClose} aria-label="Volver" className="w-11 h-11 shrink-0 rounded-full border border-white/10 flex items-center justify-center hover:border-[#c5a572]/50" data-testid="btn-quote-back"><X className="w-5 h-5" /></button>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <Lbl t="Nombre completo" req><input className={input} value={f.nombre} onChange={on("nombre")} autoComplete="name" data-testid="input-quote-nombre" /></Lbl>
        <Lbl t="Teléfono / WhatsApp" req><input className={input} value={f.telefono} onChange={on("telefono")} type="tel" inputMode="tel" autoComplete="tel" data-testid="input-quote-telefono" /></Lbl>
        <Lbl t="Correo electrónico"><input className={input} value={f.email} onChange={on("email")} type="email" autoComplete="email" data-testid="input-quote-email" /></Lbl>
        <Lbl t="Talla o medida deseada"><input className={input} value={f.talla} onChange={on("talla")} placeholder="Ej. Talla 7" data-testid="input-quote-talla" /></Lbl>
      </div>
      <Lbl t="Notas adicionales"><textarea rows={3} className={`${input} py-3 resize-y`} value={f.notas} onChange={on("notas")} placeholder="¿Quieres grabado? ¿Tipo de piedra? ¿Metal?" data-testid="input-quote-notas" /></Lbl>
      <input tabIndex={-1} autoComplete="off" value={f.website} onChange={on("website")} className="hidden" aria-hidden="true" name="website" />
      {err && <p className="text-sm text-red-300" role="alert" data-testid="quote-error">{err}</p>}
      <button type="submit" disabled={busy} className="w-full min-h-[54px] rounded-full font-semibold text-[#23180a] bg-gradient-to-r from-[#f0d391] via-[#d2ab62] to-[#b08033] shadow-[0_10px_30px_-10px_rgba(197,165,114,0.7)] hover:brightness-110 active:scale-[0.99] transition-[filter,transform] disabled:opacity-60 flex items-center justify-center gap-2" data-testid="btn-quote-submit">
        {busy && <Loader2 className="w-4 h-4 animate-spin" />} Enviar solicitud
      </button>
      <p className="text-[11px] text-center text-[#f4efe6]/40">Sin registro y sin costo. Solo usamos tus datos para responderte.</p>
    </form>
  );
};
