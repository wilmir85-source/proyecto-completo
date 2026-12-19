import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import {
  ShoppingBag, AlertTriangle, Clock, Hammer, ListChecks,
  ArrowRight, ChevronRight, Bell, Send, Plane,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { BOARD_STAGES, STAGE_STYLES, IMPORT_FLOW, isImport, isOpen, filterOrders, displayStage, stageStyleOf } from "@/lib/stages";
import { canSeeImports } from "@/lib/nav";
import { AttentionList } from "@/components/AttentionList";
import { DashboardCharts } from "@/components/DashboardCharts";
import { StuckBoard } from "@/components/StageTimes";

const eyebrow = "text-xs uppercase tracking-[0.2em] text-stone-500 dark:text-zinc-400 mb-1";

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

const DUE = {
  atrasado:  { dot: "bg-red-500",     text: "text-red-400",     label: "Atrasado" },
  por_vencer:{ dot: "bg-amber-500",   text: "text-amber-400",   label: "Por vencer" },
  al_dia:    { dot: "bg-emerald-500", text: "text-emerald-400", label: "Al día" },
  sin_fecha: { dot: "bg-zinc-500",    text: "text-zinc-500",    label: "Sin fecha" },
};

const OrderRow = ({ order: o }) => {
  const dueKey = o.estado_entrega || (o.fecha_entrega ? "al_dia" : "sin_fecha");
  const due = DUE[dueKey] || DUE.sin_fecha;
  const label = displayStage(o);
  const stageClr = stageStyleOf(label)?.chip || "bg-zinc-800/60 text-zinc-300 border-zinc-700";

  return (
    <Link
      to={`/pedidos?pedido=${o.id}`}
      className="flex items-center gap-3 p-3 md:p-4 rounded-2xl bg-white dark:bg-zinc-900/60 border border-stone-100 dark:border-white/5 hover:border-[#c5a572]/30 hover:bg-stone-50 dark:hover:bg-white/5 active:scale-[0.995] transition-all group"
      data-testid={`order-row-${o.id}`}
    >
      {/* Folio + grabado indicator */}
      <div className="flex items-center gap-1.5 shrink-0 w-[94px]">
        {o.requiere_grabado && (
          <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" title="Requiere grabado láser" />
        )}
        <span className="text-xs font-mono font-bold text-[#c5a572] truncate">
          {o.folio || "S/N"}
        </span>
      </div>

      {/* Client + description */}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100 truncate">{o.cliente}</div>
        <div className="text-xs text-stone-500 dark:text-zinc-400 truncate">{o.descripcion}</div>
      </div>

      {/* Stage badge (hidden on mobile) */}
      <span className={`hidden sm:inline-block text-xs px-2.5 py-1 rounded-full border font-semibold whitespace-nowrap shrink-0 ${stageClr}`}>
        {label}
      </span>

      {/* Due date status */}
      <div className={`flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${due.text}`}>
        <span className={`w-2 h-2 rounded-full shrink-0 ${due.dot}`} />
        <span className="hidden md:inline">{due.label}</span>
        {o.fecha_entrega && (
          <span className="hidden lg:inline text-zinc-400 ml-1">
            {new Date(o.fecha_entrega).toLocaleDateString("es", { day: "numeric", month: "short" })}
          </span>
        )}
      </div>

      <ChevronRight className="w-5 h-5 text-stone-400 dark:text-zinc-500 group-hover:translate-x-0.5 transition-transform shrink-0" />
    </Link>
  );
};

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [allOrders, setAllOrders] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [lastReminder, setLastReminder] = useState(null);
  const [activeFilter, setActiveFilter] = useState(null);
  const isAdminVentas = ["admin", "ventas"].includes(user?.role);

  useEffect(() => {
    api.get("/stats").then((r) => setStats(r.data)).catch(() => {});
    api.get("/orders").then((r) => setAllOrders(r.data)).catch(() => {});
    api.get("/tasks").then((r) => setTasks(r.data.filter((t) => !t.completada).slice(0, 5))).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isAdminVentas) return;
    api.get("/reminders").then((r) => { if (r.data?.[0]) setLastReminder(r.data[0]); }).catch(() => {});
  }, [isAdminVentas]);

  // --- Filter derivations ---
  const activeOrders = filterOrders(allOrders, "open", user);
  const atrasados = filterOrders(allOrders, "late", user);
  const porVencer = filterOrders(allOrders, "soon", user);
  const mine = filterOrders(allOrders, "mine", user);
  const imports = activeOrders.filter(isImport);
  const importStep = (o) => o.paso_actual || IMPORT_FLOW[0];

  const baseList =
    activeFilter === "late" ? atrasados
    : activeFilter === "soon" ? porVencer
    : activeFilter === "mine" ? mine
    : activeOrders;

  const sortedOrders = [...baseList].sort((a, b) => {
    const ord = { atrasado: 0, por_vencer: 1, al_dia: 2, sin_fecha: 3 };
    const sa = ord[a.estado_entrega] ?? 3;
    const sb = ord[b.estado_entrega] ?? 3;
    if (sa !== sb) return sa - sb;
    if (a.fecha_entrega && b.fecha_entrega) return new Date(a.fecha_entrega) - new Date(b.fecha_entrega);
    return 0;
  });

  const listLabel =
    activeFilter === "late" ? "Pedidos atrasados"
    : activeFilter === "soon" ? "Pedidos por vencer"
    : activeFilter === "mine" ? "Mis trabajos"
    : "Pedidos en proceso";

  const toggleFilter = (key) => setActiveFilter((f) => (f === key ? null : key));

  return (
    <div className="p-4 md:p-8 lg:p-10 max-w-[1500px] space-y-8 md:space-y-10">

      {/* Header */}
      <header className="pt-2">
        <div className={eyebrow}>
          {new Date().toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" })}
        </div>
        <h1 className="font-display text-4xl lg:text-6xl text-stone-900 dark:text-white leading-tight">
          {greeting()},{" "}
          <span className="text-gold-gradient">{user?.name?.split(" ")[0]}</span>
        </h1>
        <p className="text-stone-500 dark:text-zinc-400 mt-2 text-sm">
          Toca una tarjeta para filtrar los pedidos de abajo.
        </p>
      </header>

      {/* BLOQUE 1 — Stats (filter buttons) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 md:gap-4" data-testid="stats-grid">
        <StatCard
          icon={ShoppingBag} label="Pedidos activos" value={activeOrders.length}
          tone="default" active={activeFilter === "total"}
          onClick={() => toggleFilter("total")} testid="stat-total"
        />
        <StatCard
          icon={AlertTriangle} label="Atrasados" value={atrasados.length}
          tone="danger" active={activeFilter === "late"}
          onClick={() => toggleFilter("late")} testid="stat-overdue"
        />
        <StatCard
          icon={Clock} label="Vencen en 48 h" value={porVencer.length}
          tone="warning" active={activeFilter === "soon"}
          onClick={() => toggleFilter("soon")} testid="stat-soon"
        />
        <StatCard
          icon={Hammer} label="Mis trabajos" value={mine.length}
          tone="success" active={activeFilter === "mine"}
          onClick={() => toggleFilter("mine")} testid="stat-mine"
        />
        <StatCard
          icon={ListChecks} label="Tareas pendientes"
          value={stats?.tareas_pendientes ?? tasks.length}
          tone="accent" active={false}
          onClick={() => navigate("/tareas")} testid="stat-tasks"
        />
      </div>

      {/* Reminder widget — admin/ventas only */}
      {isAdminVentas && (
        <div
          className="card-glass rounded-2xl px-5 py-3.5 flex items-center justify-between gap-4 flex-wrap border border-amber-500/10"
          data-testid="reminder-widget"
        >
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-xl bg-amber-500/10 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 text-[#c5a572]" strokeWidth={1.5} />
            </span>
            <div className="text-sm text-stone-600 dark:text-zinc-300">
              {lastReminder ? (
                <>
                  Último recordatorio:{" "}
                  <strong className="text-stone-900 dark:text-zinc-100">
                    {relTime(lastReminder.sent_at)}
                  </strong>
                  <span className="text-stone-400 dark:text-zinc-500">
                    {" "}· {lastReminder.total_orders} pedido{lastReminder.total_orders !== 1 ? "s" : ""}
                  </span>
                </>
              ) : (
                <span className="text-stone-500 dark:text-zinc-400">Aún no se han enviado recordatorios.</span>
              )}
              <span className="ml-3 text-xs text-stone-400 dark:text-zinc-500">Próximo: 8:00 AM</span>
            </div>
          </div>
          <Link
            to="/recordatorios"
            className="btn-soft flex items-center gap-2 text-xs min-h-[40px] px-4 rounded-xl font-medium shrink-0"
            data-testid="link-reminders"
          >
            <Send className="w-3.5 h-3.5" /> Ver historial
          </Link>
        </div>
      )}

      {/* Importaciones (USA → GT) */}
      {imports.length > 0 && (
        <section className="card-glass rounded-2xl p-5 md:p-6" data-testid="imports-block">
          <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
            <div className="flex items-center gap-2">
              <Plane className="w-5 h-5 text-[#c5a572]" />
              <h2 className="font-display text-xl text-stone-900 dark:text-white">Importaciones (USA → GT)</h2>
              <span className="text-sm font-semibold tnum text-stone-500 dark:text-zinc-400">({imports.length})</span>
            </div>
            {canSeeImports(user) && <Link to="/importaciones" className="btn-soft flex items-center gap-1.5 text-xs min-h-[40px] px-4 rounded-xl font-semibold" data-testid="link-importaciones">
              Ver importaciones <ArrowRight className="w-3.5 h-3.5" />
            </Link>}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
            {IMPORT_FLOW.map((step) => (
              <div key={step} className={`rounded-2xl border p-3 ${STAGE_STYLES["Importación de máquinas"].chip}`} data-testid={`import-step-count-${step}`}>
                <div className="text-xs font-bold uppercase tracking-wide leading-tight">{step}</div>
                <div className="font-display text-3xl mt-1 tnum">{imports.filter((o) => importStep(o) === step).length}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* BLOQUE 2 — Lista de pedidos (filtrable) */}
      <section data-testid="orders-list-section">
        <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
          <div>
            <div className={eyebrow}>
              {activeFilter ? "Filtrado activo" : "Vista general"}
            </div>
            <h2 className="font-display text-2xl text-stone-900 dark:text-white">{listLabel}</h2>
          </div>
          <div className="flex gap-2">
            {activeFilter && (
              <button
                onClick={() => setActiveFilter(null)}
                className="btn-soft flex items-center gap-1.5 text-xs min-h-[40px] px-4 rounded-xl font-medium"
                data-testid="btn-clear-filter"
              >
                Ver todos <span className="text-[#c5a572] ml-0.5">×</span>
              </button>
            )}
            <Link
              to="/pedidos"
              className="btn-soft flex items-center gap-1.5 text-xs min-h-[40px] px-4 rounded-xl font-medium"
              data-testid="link-ver-tablero"
            >
              Tablero <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="space-y-2">
          {sortedOrders.length === 0 ? (
            <div className="text-sm text-stone-500 dark:text-zinc-400 py-10 text-center">
              No hay pedidos en esta categoría.
            </div>
          ) : (
            sortedOrders.map((o) => <OrderRow key={o.id} order={o} />)
          )}
        </div>
      </section>

      {/* BLOQUE 3 — Secciones adicionales para admin/ventas */}
      {isAdminVentas && (
        <>
          <AttentionList orders={allOrders} />
          <StuckBoard orders={allOrders} />
          <DashboardCharts />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 md:gap-6">
            {/* Pedidos por etapa */}
            <section className="lg:col-span-2 card-glass p-5 md:p-7">
              <div className="flex items-center justify-between mb-5 gap-3">
                <div>
                  <div className={eyebrow}>Así va el taller</div>
                  <h2 className="font-display text-2xl text-stone-900 dark:text-white">Por etapa</h2>
                </div>
                <Link
                  to="/pedidos"
                  className="btn-soft flex items-center gap-1.5 text-xs min-h-[40px] px-4 rounded-xl font-medium"
                  data-testid="link-kanban"
                >
                  Tablero <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-3">
                {BOARD_STAGES.map((s) => (
                  <Link
                    key={s}
                    to={`/pedidos?stage=${s}`}
                    className={`rounded-2xl border p-4 min-h-[88px] hover:-translate-y-0.5 hover:shadow-lg transition-all ${STAGE_STYLES[s]?.chip || "bg-zinc-800/60 text-zinc-300 border-zinc-700"}`}
                    data-testid={`stage-count-${s}`}
                  >
                    <div className="text-xs uppercase tracking-wider font-semibold opacity-90 leading-tight">{s}</div>
                    <div className="font-display text-4xl mt-2 tnum">{stats?.pedidos_por_etapa?.[s] ?? 0}</div>
                  </Link>
                ))}
              </div>
            </section>

            {/* Tareas */}
            <section className="card-glass p-5 md:p-7">
              <div className="flex items-center justify-between mb-5 gap-3">
                <div>
                  <div className={eyebrow}>Agenda</div>
                  <h2 className="font-display text-2xl text-stone-900 dark:text-white">Próximas tareas</h2>
                </div>
                <Link
                  to="/tareas"
                  className="btn-soft flex items-center gap-1.5 text-xs min-h-[40px] px-4 rounded-xl font-medium"
                  data-testid="link-tasks-panel"
                >
                  Ver todas <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
              <div className="space-y-1">
                {tasks.length === 0 && (
                  <div className="text-sm text-stone-600 dark:text-zinc-400 py-4">No hay tareas pendientes.</div>
                )}
                {tasks.map((t) => (
                  <Link
                    to="/tareas"
                    key={t.id}
                    className="flex items-center gap-4 p-3 -mx-3 rounded-2xl min-h-[60px] hover:bg-amber-900/5 dark:hover:bg-white/5 active:scale-[0.99] transition-all"
                    data-testid={`task-item-${t.id}`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${t.prioridad === "alta" ? "bg-red-500" : t.prioridad === "media" ? "bg-amber-500" : "bg-stone-400"}`} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold truncate text-stone-900 dark:text-zinc-100">{t.titulo}</span>
                      {t.fecha && (
                        <span className="block text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
                          {new Date(t.fecha).toLocaleString("es")}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="w-5 h-5 text-stone-400 dark:text-zinc-500" />
                  </Link>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

/* ─── StatCard ────────────────────────────────────────────── */
const TONES = {
  default: "from-[#f3dca4] to-[#c9a058] text-[#3b2a0c]",
  danger:  "from-red-100 to-red-200 text-red-700 dark:from-red-500/20 dark:to-red-500/5 dark:text-red-300",
  warning: "from-amber-100 to-amber-200 text-amber-800 dark:from-amber-500/20 dark:to-amber-500/5 dark:text-amber-300",
  success: "from-emerald-100 to-emerald-200 text-emerald-800 dark:from-emerald-500/20 dark:to-emerald-500/5 dark:text-emerald-300",
  accent:  "from-cyan-100 to-cyan-200 text-cyan-800 dark:from-cyan-500/20 dark:to-cyan-500/5 dark:text-cyan-300",
};

function StatCard({ icon: Icon, label, value, tone = "default", active, onClick, testid }) {
  return (
    <button
      onClick={onClick}
      className={`card-glass p-4 md:p-5 w-full text-left group hover:-translate-y-0.5 active:scale-[0.98] transition-all rounded-2xl ${active ? "ring-2 ring-[#c5a572] border-[#c5a572]/60" : ""}`}
      data-testid={testid}
    >
      <div className="flex items-start justify-between mb-3">
        <span className={`w-10 h-10 rounded-2xl bg-gradient-to-br flex items-center justify-center shadow-sm ${TONES[tone]}`}>
          <Icon className="w-5 h-5" strokeWidth={1.5} />
        </span>
        {active && (
          <span className="text-[11px] text-[#c5a572] font-extrabold uppercase tracking-widest leading-none pt-1">
            Filtrando
          </span>
        )}
      </div>
      <div className="font-display text-5xl text-gold-gradient leading-none tnum">{value}</div>
      <div className="text-sm text-stone-700 dark:text-zinc-200 mt-2 font-semibold leading-tight">{label}</div>
    </button>
  );
}
