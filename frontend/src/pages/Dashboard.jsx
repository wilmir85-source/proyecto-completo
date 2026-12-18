import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { ShoppingBag, AlertTriangle, Clock, Hammer, ListChecks, ArrowRight, ChevronRight, Bell, Gem, Send } from "lucide-react";
import { Link } from "react-router-dom";
import { STAGES, STAGE_STYLES } from "@/lib/stages";
import { AttentionList } from "@/components/AttentionList";
import { DashboardCharts } from "@/components/DashboardCharts";
import { StuckBoard } from "@/components/StageTimes";

const stageColors = Object.fromEntries(STAGES.map((s) => [s, STAGE_STYLES[s]?.chip || "bg-zinc-800 text-zinc-300"]));
const eyebrow = "text-xs uppercase tracking-[0.2em] text-stone-500 dark:text-zinc-400 mb-1";
const rowCls = "flex items-center gap-4 p-3 -mx-3 rounded-2xl min-h-[60px] hover:bg-amber-900/5 dark:hover:bg-white/5 active:scale-[0.99] transition-all";

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
};

const relTime = (iso) => {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 60_000) return "hace un momento";
  if (ms < 3_600_000) return `hace ${Math.floor(ms / 60_000)} min`;
  if (ms < 86_400_000) return `hace ${Math.floor(ms / 3_600_000)} h`;
  return new Date(iso).toLocaleString("es", { weekday: "short", hour: "2-digit", minute: "2-digit" });
};

const SectionHead = ({ kicker, title, to, linkLabel, testid }) => (
  <div className="flex items-center justify-between mb-5 gap-3">
    <div><div className={eyebrow}>{kicker}</div><h2 className="font-display text-2xl text-stone-900 dark:text-white">{title}</h2></div>
    {to && (
      <Link to={to} data-testid={testid} className="btn-soft inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl text-sm font-semibold">
        {linkLabel} <ArrowRight className="w-4 h-4" />
      </Link>
    )}
  </div>
);

// Tarjeta horizontal de pedido en proceso (Spotify-style)
const ProcessCard = ({ order: o }) => {
  const steps = o.ruta?.length || 0;
  const progress = steps > 1 && o.paso != null ? Math.round((o.paso / (steps - 1)) * 100) : 0;
  const stageClr = STAGE_STYLES[o.stage]?.chip || "bg-zinc-800/60 text-zinc-300 border-zinc-700";
  const thumb = o.fotos?.[0];
  return (
    <Link to={`/pedidos?pedido=${o.id}`}
      className="card-glass shrink-0 w-[200px] md:w-[220px] flex flex-col rounded-2xl overflow-hidden hover:-translate-y-1 hover:shadow-lg transition-all duration-200 active:scale-[0.97] border border-white/5 hover:border-[#c5a572]/30"
      data-testid={`en-proceso-${o.id}`}>
      <div className="w-full h-28 bg-gradient-to-br from-amber-900/20 to-zinc-900 flex items-center justify-center overflow-hidden shrink-0">
        {thumb
          ? <img src={thumb} className="w-full h-full object-cover" alt="" loading="lazy" />
          : <Gem className="w-10 h-10 text-[#c5a572]/30" strokeWidth={1} />}
      </div>
      <div className="p-4 flex flex-col flex-1 gap-2">
        <div>
          <div className="text-xs font-mono text-[#c5a572] mb-0.5">{o.folio || "—"}</div>
          <div className="text-sm font-semibold truncate text-stone-900 dark:text-zinc-100">{o.cliente}</div>
          <div className="text-xs text-stone-500 dark:text-zinc-400 truncate">{o.descripcion}</div>
        </div>
        <div className="mt-auto space-y-2">
          <span className={`inline-block text-xs px-2.5 py-1 rounded-full border font-semibold ${stageClr}`}>{o.stage}</span>
          {progress > 0 && (
            <div className="h-1 bg-stone-200 dark:bg-zinc-800 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-[#c5a572] to-[#e8c990] rounded-full transition-all" style={{ width: `${progress}%` }} />
            </div>
          )}
        </div>
      </div>
    </Link>
  );
};

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [allOrders, setAllOrders] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [lastReminder, setLastReminder] = useState(null);
  const isAdminVentas = ["admin", "ventas"].includes(user?.role);
  const recentOrders = allOrders.slice(0, 6);

  // Pedidos en proceso activo (no Ventas, no Terminado/Entregado, no archivados)
  const enProceso = allOrders
    .filter((o) => !o.is_archived && !["Ventas", "Terminado", "Entregado"].includes(o.stage))
    .slice(0, 15);

  useEffect(() => {
    api.get("/stats").then((r) => setStats(r.data)).catch(() => {});
    api.get("/orders").then((r) => setAllOrders(r.data)).catch(() => {});
    api.get("/tasks").then((r) => setTasks(r.data.filter((t) => !t.completada).slice(0, 5))).catch(() => {});
  }, []);

  // Cargar último recordatorio (solo admin/ventas)
  useEffect(() => {
    if (!isAdminVentas) return;
    api.get("/reminders").then((r) => { if (r.data?.[0]) setLastReminder(r.data[0]); }).catch(() => {});
  }, [isAdminVentas]);

  return (
    <div className="p-4 md:p-8 lg:p-10 max-w-[1500px] space-y-8 md:space-y-10">
      <header className="pt-2">
        <div className={eyebrow}>{new Date().toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" })}</div>
        <h1 className="font-display text-4xl lg:text-6xl text-stone-900 dark:text-white leading-tight">
          {greeting()}, <span className="text-gold-gradient">{user?.name?.split(" ")[0]}</span>
        </h1>
        <p className="text-stone-600 dark:text-zinc-400 mt-3 text-base max-w-xl">Toca cualquier tarjeta para ir directo a lo que necesitas.</p>
      </header>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 md:gap-5" data-testid="stats-grid">
        <StatCard to="/pedidos" icon={ShoppingBag} label="Pedidos activos" value={stats?.pedidos_activos ?? 0} testid="stat-total" />
        <StatCard to="/pedidos?filter=atrasados" icon={AlertTriangle} label="Atrasados" value={stats?.pedidos_atrasados ?? 0} tone="danger" testid="stat-overdue" />
        <StatCard to="/pedidos?filter=por_vencer" icon={Clock} label="Vencen en 48 h" value={stats?.pedidos_por_vencer ?? 0} tone="warning" testid="stat-soon" />
        <StatCard to="/mis-trabajos" icon={Hammer} label="Mis trabajos" value={stats?.mis_trabajos ?? 0} tone="success" testid="stat-mine" />
        <StatCard to="/tareas" icon={ListChecks} label="Tareas pendientes" value={stats?.tareas_pendientes ?? 0} tone="accent" testid="stat-tasks" />
      </div>

      {/* Reminder widget — solo admin/ventas */}
      {isAdminVentas && (
        <div className="card-glass rounded-2xl px-5 py-3.5 flex items-center justify-between gap-4 flex-wrap border border-amber-500/10" data-testid="reminder-widget">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-xl bg-amber-500/10 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 text-[#c5a572]" strokeWidth={1.5} />
            </span>
            <div className="text-sm text-stone-600 dark:text-zinc-300">
              {lastReminder
                ? <>Último recordatorio automático: <strong className="text-stone-900 dark:text-zinc-100">{relTime(lastReminder.sent_at)}</strong>
                   <span className="text-stone-400 dark:text-zinc-500"> · {lastReminder.total_orders} pedido{lastReminder.total_orders !== 1 ? "s" : ""} · {lastReminder.recipients_count} persona{lastReminder.recipients_count !== 1 ? "s" : ""}</span></>
                : <span className="text-stone-500 dark:text-zinc-400">Aún no se han enviado recordatorios automáticos.</span>}
              <span className="ml-3 text-xs text-stone-400 dark:text-zinc-500">Próximo: 8:00 AM</span>
            </div>
          </div>
          <Link to="/recordatorios" className="btn-soft flex items-center gap-2 text-xs min-h-[40px] px-4 rounded-xl font-medium shrink-0" data-testid="link-reminders">
            <Send className="w-3.5 h-3.5" /> Ver historial
          </Link>
        </div>
      )}

      {/* En Proceso Ahora — Spotify-style horizontal scroll */}
      {enProceso.length > 0 && (
        <section data-testid="en-proceso-section">
          <SectionHead kicker="Activo ahora" title="En Proceso" to="/pedidos" linkLabel="Ver todos" testid="link-en-proceso" />
          <div className="flex gap-4 overflow-x-auto -mx-4 md:-mx-8 lg:-mx-10 px-4 md:px-8 lg:px-10 pb-3 scrollbar-thin">
            {enProceso.map((o) => <ProcessCard key={o.id} order={o} />)}
          </div>
        </section>
      )}

      <AttentionList orders={allOrders} />
      <StuckBoard orders={allOrders} />
      <DashboardCharts />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 md:gap-6">
        <section className="lg:col-span-2 card-glass p-5 md:p-7">
          <SectionHead kicker="Así va el taller" title="Pedidos por etapa" to="/pedidos" linkLabel="Ver tablero" testid="link-kanban" />
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-3">
            {STAGES.map((s) => (
              <Link key={s} to={`/pedidos?stage=${s}`} className={`rounded-2xl border p-4 min-h-[96px] hover:-translate-y-0.5 hover:shadow-lg transition-all ${stageColors[s]}`} data-testid={`stage-count-${s}`}>
                <div className="text-xs uppercase tracking-wider font-semibold opacity-90 leading-tight">{s}</div>
                <div className="font-display text-4xl mt-2">{stats?.pedidos_por_etapa?.[s] ?? 0}</div>
              </Link>
            ))}
          </div>
        </section>

        <section className="card-glass p-5 md:p-7">
          <SectionHead kicker="Agenda" title="Próximas tareas" to="/tareas" linkLabel="Ver todas" testid="link-tasks" />
          <div className="space-y-1">
            {tasks.length === 0 && <div className="text-sm text-stone-600 dark:text-zinc-400 py-4">No hay tareas pendientes.</div>}
            {tasks.map((t) => (
              <Link to="/tareas" key={t.id} className={rowCls} data-testid={`task-item-${t.id}`}>
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${t.prioridad === "alta" ? "bg-red-500" : t.prioridad === "media" ? "bg-amber-500" : "bg-stone-400"}`} />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold truncate text-stone-900 dark:text-zinc-100">{t.titulo}</span>
                  {t.fecha && <span className="block text-xs text-stone-500 dark:text-zinc-400 mt-0.5">{new Date(t.fecha).toLocaleString("es")}</span>}
                </span>
                <ChevronRight className="w-5 h-5 text-stone-400 dark:text-zinc-500" />
              </Link>
            ))}
          </div>
        </section>
      </div>

      <section className="card-glass p-5 md:p-7">
        <SectionHead kicker="Lo último" title="Pedidos recientes" to="/pedidos" linkLabel="Ver todos" testid="link-recent" />
        <div className="space-y-1">
          {recentOrders.length === 0 && <div className="text-sm text-stone-600 dark:text-zinc-400 py-6">Aún no hay pedidos. Toca el botón + para crear el primero.</div>}
          {recentOrders.map((o) => (
            <Link to={`/pedidos?pedido=${o.id}`} key={o.id} className={rowCls} data-testid={`order-row-${o.id}`}>
              <span className={`text-xs px-2.5 py-1 rounded-full border font-semibold shrink-0 ${stageColors[o.stage]}`}>{o.stage}</span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold truncate text-stone-900 dark:text-zinc-100">{o.cliente}</span>
                <span className="block text-xs text-stone-500 dark:text-zinc-400 truncate">{o.descripcion}</span>
              </span>
              <span className="hidden sm:block text-xs text-stone-500 dark:text-zinc-400">{o.fecha_entrega ? new Date(o.fecha_entrega).toLocaleDateString("es") : "—"}</span>
              <ChevronRight className="w-5 h-5 text-stone-400 dark:text-zinc-500 shrink-0" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

const TONES = {
  default: "from-[#f3dca4] to-[#c9a058] text-[#3b2a0c]",
  danger: "from-red-100 to-red-200 text-red-700 dark:from-red-500/20 dark:to-red-500/5 dark:text-red-300",
  warning: "from-amber-100 to-amber-200 text-amber-800 dark:from-amber-500/20 dark:to-amber-500/5 dark:text-amber-300",
  success: "from-emerald-100 to-emerald-200 text-emerald-800 dark:from-emerald-500/20 dark:to-emerald-500/5 dark:text-emerald-300",
  accent: "from-cyan-100 to-cyan-200 text-cyan-800 dark:from-cyan-500/20 dark:to-cyan-500/5 dark:text-cyan-300",
};

function StatCard({ to, icon: Icon, label, value, tone = "default", testid }) {
  return (
    <Link to={to} className="card-glass p-4 md:p-5 block group hover:-translate-y-1 active:scale-[0.98] transition-transform" data-testid={testid}>
      <div className="flex items-start justify-between mb-4">
        <span className={`w-11 h-11 rounded-2xl bg-gradient-to-br flex items-center justify-center shadow-sm ${TONES[tone]}`}>
          <Icon className="w-5 h-5" strokeWidth={1.5} />
        </span>
        <ArrowRight className="w-4 h-4 text-stone-400 dark:text-zinc-500 group-hover:translate-x-0.5 transition-transform" />
      </div>
      <div className="font-display text-5xl text-gold-gradient leading-none">{value}</div>
      <div className="text-sm text-stone-600 dark:text-zinc-300 mt-2 font-medium">{label}</div>
    </Link>
  );
}
