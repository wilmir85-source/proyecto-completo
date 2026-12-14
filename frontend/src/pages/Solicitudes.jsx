import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Phone, MessageCircle, Mail, Check, Ban, RotateCcw, Gem, Loader2, Inbox } from "lucide-react";
import { fmtDate } from "@/lib/stages";

const TABS = [["Nueva", "Nuevas"], ["Atendida", "Atendidas"], ["Descartada", "Descartadas"], ["", "Todas"]];
const TONE = { Nueva: "bg-[#c5a572]/15 text-[var(--m-gold)]", Atendida: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300", Descartada: "bg-[var(--m-surface-2)] text-[var(--m-muted)]" };
const btn = "min-h-[44px] px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-[background-color,transform]";

const Item = ({ s, focus, onEstado }) => {
  const tel = s.telefono.replace(/\D/g, "");
  return (
    <article id={`sol-${s.id}`} data-testid={`solicitud-${s.id}`}
      className={`rounded-2xl border bg-[var(--m-surface)] p-4 sm:p-5 flex flex-col sm:flex-row gap-4 ${focus ? "border-[#c5a572] ring-2 ring-[#c5a572]/30" : "border-[var(--m-border)]"}`}>
      <div className="w-full sm:w-28 aspect-square sm:h-28 rounded-xl overflow-hidden bg-[var(--m-inset)] shrink-0">
        {s.foto ? <img src={s.foto} alt={s.molde_nombre} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><Gem className="w-8 h-8 text-[#c5a572]/50" /></div>}
      </div>
      <div className="flex-1 min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-xs font-semibold rounded-full px-2.5 py-1 ${TONE[s.estado]}`} data-testid={`solicitud-estado-${s.id}`}>{s.estado}</span>
          <span className="text-xs text-[var(--m-muted)]">{fmtDate(s.fecha)}</span>
        </div>
        <h3 className="text-lg font-semibold text-[var(--m-text)]">{s.nombre}</h3>
        <p className="text-sm text-[var(--m-muted)]">Interesado en <b className="text-[var(--m-gold)]">{s.molde_nombre}</b> · {s.categoria}</p>
        {(s.talla || s.notas) && <div className="text-sm text-[var(--m-text)]/85 space-y-0.5">{s.talla && <div>Talla: {s.talla}</div>}{s.notas && <div className="whitespace-pre-line">“{s.notas}”</div>}</div>}
        <div className="flex flex-wrap gap-2 pt-1">
          <a href={`tel:${s.telefono}`} className={`${btn} border border-[var(--m-border)]`} data-testid={`btn-call-${s.id}`}><Phone className="w-4 h-4" /> {s.telefono}</a>
          <a href={`https://wa.me/${tel}?text=${encodeURIComponent(`Hola ${s.nombre.split(" ")[0]}, te escribimos de Mundo de Joyas por tu interés en ${s.molde_nombre}.`)}`} target="_blank" rel="noreferrer" className={`${btn} bg-[#1f9d55] text-white`} data-testid={`btn-wa-${s.id}`}><MessageCircle className="w-4 h-4" /> WhatsApp</a>
          {s.email && <a href={`mailto:${s.email}`} className={`${btn} border border-[var(--m-border)]`} data-testid={`btn-mail-${s.id}`}><Mail className="w-4 h-4" /> Correo</a>}
        </div>
      </div>
      <div className="flex sm:flex-col gap-2 sm:w-40 shrink-0">
        {s.estado !== "Atendida" && <button type="button" onClick={() => onEstado(s, "Atendida")} className={`${btn} btn-gold flex-1`} data-testid={`btn-attend-${s.id}`}><Check className="w-4 h-4" /> Atendida</button>}
        {s.estado !== "Descartada" && <button type="button" onClick={() => onEstado(s, "Descartada")} className={`${btn} flex-1 border border-[var(--m-border)] text-[var(--m-muted)]`} data-testid={`btn-discard-${s.id}`}><Ban className="w-4 h-4" /> Descartar</button>}
        {s.estado !== "Nueva" && <button type="button" onClick={() => onEstado(s, "Nueva")} className={`${btn} flex-1 text-[var(--m-gold)]`} data-testid={`btn-reopen-${s.id}`}><RotateCcw className="w-4 h-4" /> Reabrir</button>}
      </div>
    </article>
  );
};

export default function Solicitudes() {
  const [params] = useSearchParams();
  const focus = params.get("id");
  const [list, setList] = useState(null);
  const [tab, setTab] = useState("Nueva");
  const load = () => api.get("/solicitudes-catalogo").then((r) => setList(r.data)).catch(() => toast.error("No se pudieron cargar las solicitudes"));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!focus || !list) return;
    const s = list.find((x) => x.id === focus);
    if (s) { setTab(s.estado); setTimeout(() => document.getElementById(`sol-${focus}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 150); }
  }, [focus, list]);
  const shown = useMemo(() => (list || []).filter((s) => !tab || s.estado === tab), [list, tab]);
  const count = (e) => (list || []).filter((s) => !e || s.estado === e).length;
  const onEstado = async (s, estado) => {
    try { await api.patch(`/solicitudes-catalogo/${s.id}`, { estado }); toast.success(`Marcada como ${estado.toLowerCase()}`); load(); }
    catch { toast.error("No se pudo actualizar"); }
  };
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 pb-40 lg:pb-10" data-testid="solicitudes-page">
      <h1 className="font-display text-4xl sm:text-5xl text-[var(--m-text)]">Solicitudes de catálogo</h1>
      <p className="text-[var(--m-muted)] mt-2">Clientes que pidieron cotización desde el catálogo público.</p>
      <div className="flex gap-2 overflow-x-auto mt-6 pb-1">
        {TABS.map(([k, l]) => (
          <button key={l} type="button" onClick={() => setTab(k)} data-testid={`tab-solicitudes-${l.toLowerCase()}`}
            className={`shrink-0 min-h-[44px] px-4 rounded-full text-sm transition-colors ${tab === k ? "btn-gold font-semibold" : "border border-[var(--m-border)] bg-[var(--m-surface)] text-[var(--m-text)]"}`}>
            {l} <span className="opacity-70 tabular-nums">{count(k)}</span>
          </button>
        ))}
      </div>
      <div className="mt-6 space-y-3">
        {!list ? <div className="py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#c5a572]" /></div>
          : shown.length ? shown.map((s) => <Item key={s.id} s={s} focus={s.id === focus} onEstado={onEstado} />)
          : <div className="py-20 text-center text-[var(--m-muted)]" data-testid="solicitudes-empty"><Inbox className="w-10 h-10 mx-auto mb-3 text-[#c5a572]/50" strokeWidth={1.2} />No hay solicitudes aquí.</div>}
      </div>
    </div>
  );
}
