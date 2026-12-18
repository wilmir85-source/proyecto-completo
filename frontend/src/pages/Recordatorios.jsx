import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Bell, ChevronDown, ChevronUp, Send, RefreshCw, Users, Package, AlertTriangle, FileText } from "lucide-react";
import { Link } from "react-router-dom";

const TYPE_META = {
  overdue_summary: { label: "Resumen de atrasos", icon: AlertTriangle, color: "text-amber-600 dark:text-amber-400", bg: "bg-amber-500/10 border-amber-500/20" },
  pause_reminders: { label: "Recordatorio de pausas", icon: Bell, color: "text-blue-600 dark:text-blue-400", bg: "bg-blue-500/10 border-blue-500/20" },
  weekly_report: { label: "Reporte semanal", icon: FileText, color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/10 border-emerald-500/20" },
  manual: { label: "Enviado manualmente", icon: Send, color: "text-[#c5a572]", bg: "bg-amber-500/10 border-amber-500/20" },
};

const relTime = (iso) => {
  if (!iso) return "—";
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 60_000) return "hace un momento";
  if (ms < 3_600_000) return `hace ${Math.floor(ms / 60_000)} min`;
  if (ms < 86_400_000) return `hace ${Math.floor(ms / 3_600_000)} h`;
  if (ms < 172_800_000) return "ayer";
  return new Date(iso).toLocaleString("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleString("es", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

function LogCard({ log }) {
  const [open, setOpen] = useState(false);
  const meta = TYPE_META[log.type] || TYPE_META.overdue_summary;
  const Icon = meta.icon;

  return (
    <div className={`card-glass border rounded-2xl overflow-hidden transition-all duration-200 ${meta.bg}`} data-testid={`reminder-log-${log.id}`}>
      <button onClick={() => setOpen(!open)} className="w-full flex items-center gap-4 p-4 md:p-5 text-left hover:bg-white/5 transition-colors active:scale-[0.995]">
        <span className={`w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0 ${meta.color}`}>
          <Icon className="w-5 h-5" strokeWidth={1.5} />
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-sm font-semibold ${meta.color}`}>{meta.label}</span>
            {log.triggered_by && log.triggered_by !== "auto" && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-[#c5a572]/20 text-[#c5a572] border border-[#c5a572]/30">Manual · {log.triggered_by}</span>
            )}
          </div>
          <div className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">{fmtDate(log.sent_at)}</div>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <div className="hidden sm:flex flex-col items-end gap-1">
            {log.recipients_count > 0 && (
              <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-zinc-400">
                <Users className="w-3.5 h-3.5" />
                {log.recipients_count} {log.recipients_count === 1 ? "persona" : "personas"}
              </div>
            )}
            {log.total_orders > 0 && (
              <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-zinc-400">
                <Package className="w-3.5 h-3.5" />
                {log.total_orders} {log.total_orders === 1 ? "pedido" : "pedidos"}
              </div>
            )}
          </div>
          {open ? <ChevronUp className="w-4 h-4 text-stone-400" /> : <ChevronDown className="w-4 h-4 text-stone-400" />}
        </div>
      </button>

      {open && (
        <div className="border-t border-white/10 px-4 pb-4 md:px-5 md:pb-5 animate-in fade-in slide-in-from-top-2 duration-200">
          {log.recipients?.length > 0 && (
            <div className="mt-4">
              <div className="text-xs uppercase tracking-widest text-stone-500 dark:text-zinc-400 mb-3">Enviado a</div>
              <div className="flex flex-wrap gap-2">
                {log.recipients.map((name, i) => (
                  <span key={i} className="text-xs px-3 py-1.5 rounded-full bg-white/10 border border-white/10 text-stone-700 dark:text-zinc-200">
                    {name}
                  </span>
                ))}
              </div>
            </div>
          )}
          {log.details?.map((d, i) => d.orders?.length > 0 && (
            <div key={i} className="mt-4">
              {log.details.length > 1 && (
                <div className="text-xs font-semibold text-stone-600 dark:text-zinc-300 mb-2">{d.name} · {d.order_count} pedido{d.order_count !== 1 ? "s" : ""}</div>
              )}
              <div className="space-y-1.5">
                {d.orders.map((o, j) => (
                  <Link key={j} to={`/pedidos?pedido=${o.folio}`}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors" data-testid={`reminder-order-${j}`}>
                    <span className="text-xs font-mono text-[#c5a572]">{o.folio || "S/N"}</span>
                    <span className="flex-1 text-sm text-stone-800 dark:text-zinc-100 truncate">{o.cliente}</span>
                    <span className="text-xs text-stone-400 dark:text-zinc-500 shrink-0">{o.stage}</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
          {!log.details?.some(d => d.orders?.length > 0) && (
            <p className="text-sm text-stone-500 dark:text-zinc-400 mt-3">No hay detalle de pedidos disponible.</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function Recordatorios() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/reminders");
      setLogs(data);
    } catch {
      toast.error("No se pudieron cargar los recordatorios");
    }
    setLoading(false);
  };

  const sendManual = async () => {
    if (!window.confirm("¿Enviar el resumen de atrasos ahora a todos los trabajadores?")) return;
    setSending(true);
    try {
      await api.post("/reminders/send");
      toast.success("Recordatorio enviado. El log se actualizará en unos segundos.");
      setTimeout(load, 3000);
    } catch {
      toast.error("Error al enviar el recordatorio");
    }
    setSending(false);
  };

  useEffect(() => { load(); }, []);

  return (
    <div className="p-4 md:p-8 lg:p-10 max-w-4xl space-y-6">
      <header className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="text-xs uppercase tracking-[0.3em] text-stone-500 dark:text-zinc-400 mb-2">Admin · Visibilidad</div>
          <h1 className="font-display text-4xl lg:text-5xl text-stone-900 dark:text-white">Recordatorios</h1>
          <p className="text-stone-600 dark:text-zinc-400 mt-2 text-base max-w-lg">Historial de notificaciones automáticas enviadas al equipo.</p>
        </div>
        <div className="flex gap-2 mt-1">
          <button onClick={load} disabled={loading} data-testid="btn-refresh-reminders"
            className="btn-soft flex items-center gap-2 min-h-[48px] px-4 rounded-xl text-sm font-medium disabled:opacity-50">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> Actualizar
          </button>
          <button onClick={sendManual} disabled={sending} data-testid="btn-send-manual-reminder"
            className="flex items-center gap-2 min-h-[48px] px-5 rounded-xl text-sm font-semibold bg-[#c5a572] text-black hover:bg-[#d4b88a] transition-colors disabled:opacity-50 active:scale-[0.98]">
            <Send className="w-4 h-4" /> {sending ? "Enviando…" : "Enviar recordatorio ahora"}
          </button>
        </div>
      </header>

      {/* Resumen de crons */}
      <div className="card-glass rounded-2xl p-4 md:p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
        <div>
          <div className="text-xs uppercase tracking-widest text-stone-500 dark:text-zinc-400 mb-1">Resumen de atrasos</div>
          <div className="font-semibold text-stone-900 dark:text-zinc-100">Diario · 8:00 AM</div>
          <div className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">Hora Guatemala</div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-widest text-stone-500 dark:text-zinc-400 mb-1">Recordatorio de pausas</div>
          <div className="font-semibold text-stone-900 dark:text-zinc-100">Cada hora</div>
          <div className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">Solo pedidos &gt; 24h pausados</div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-widest text-stone-500 dark:text-zinc-400 mb-1">Reporte semanal</div>
          <div className="font-semibold text-stone-900 dark:text-zinc-100">Lunes · 8:00 AM</div>
          <div className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">Solo para admin</div>
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-16">
          <RefreshCw className="w-6 h-6 animate-spin text-[#c5a572]" />
        </div>
      )}

      {!loading && logs.length === 0 && (
        <div className="card-glass rounded-2xl p-10 text-center">
          <Bell className="w-10 h-10 text-stone-300 dark:text-zinc-600 mx-auto mb-3" />
          <div className="text-stone-500 dark:text-zinc-400 text-base">Aún no se han enviado recordatorios.</div>
          <div className="text-xs text-stone-400 dark:text-zinc-500 mt-1">Los recordatorios automáticos comienzan a registrarse aquí a partir de ahora.</div>
        </div>
      )}

      {!loading && logs.length > 0 && (
        <div className="space-y-3">
          <div className="text-xs text-stone-500 dark:text-zinc-400 pb-1">{logs.length} registros</div>
          {logs.map((log) => <LogCard key={log.id} log={log} />)}
        </div>
      )}
    </div>
  );
}
