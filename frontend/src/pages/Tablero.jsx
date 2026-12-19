import { useEffect, useState, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { STAGES, STAGE_STYLES, apiError, filterOrders, canWorkOn } from "@/lib/stages";
import { useAuth } from "@/context/AuthContext";
import { useUsers } from "@/hooks/useUsers";
import { OrderDetail } from "@/components/OrderDetail";
import { OrderCard } from "@/components/OrderCard";
import { NewOrderDialog } from "@/components/NewOrderDialog";
import { useFinishOrder } from "@/components/FinishOrderDialog";
import { User, AlertTriangle, Clock, EyeOff, Eye } from "lucide-react";

const canWork = canWorkOn;

// ---- Vista móvil: lista vertical por etapa ----
const DESKTOP_Q = "(min-width: 768px)";
const STICKY_OFFSET = 24;

const useIsDesktop = () => {
  const [match, setMatch] = useState(() => window.matchMedia(DESKTOP_Q).matches);
  useEffect(() => {
    const m = window.matchMedia(DESKTOP_Q);
    const h = (e) => setMatch(e.matches);
    m.addEventListener("change", h);
    return () => m.removeEventListener("change", h);
  }, []);
  return match;
};

const dueRank = (o) => (o.estado_entrega === "atrasado" ? 0 : 1);
const dueTime = (o) => (o.fecha_entrega ? new Date(o.fecha_entrega).getTime() : Infinity);
const byDue = (a, b) => dueRank(a) - dueRank(b) || dueTime(a) - dueTime(b);

const StageDots = ({ stages, active, onPick }) => (
  <div className="flex items-center justify-center gap-1 pb-3 -mt-1" role="tablist" aria-label="Etapas" data-testid="stage-dots">
    {stages.map((s) => (
      <button key={s} role="tab" aria-selected={s === active} aria-label={s} onClick={() => onPick(s)}
        className="h-6 flex items-center px-[3px]" data-testid={`stage-dot-${s}`}>
        <span className={`block h-2 rounded-full transition-all duration-300 ${s === active ? "w-6 bg-[#c5a572]" : "w-2 bg-zinc-600"}`} />
      </button>
    ))}
  </div>
);

const StageSection = ({ stage, list, renderCard }) => {
  const a = STAGE_STYLES[stage];
  return (
    <section id={`kanban-col-${stage.replace(/\s+/g, "-")}`} data-stage={stage} className="stage-section" data-testid={`stage-section-${stage}`}>
      <div className="stage-sticky sticky top-0 z-10 -mx-4 px-4 pt-3" data-testid={`stage-header-${stage}`}>
        <div className="flex items-center justify-between pb-2">
          <span className={`font-display text-lg tracking-wide ${a.text}`}>{stage}</span>
          <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-white/10 text-zinc-300" data-testid={`stage-count-${stage}`}>{list.length}</span>
        </div>
        <div className={`h-[3px] rounded-full ${a.bar}`} />
      </div>
      {list.length === 0 ? (
        <div className="text-sm text-zinc-400 py-3 px-1" data-testid={`stage-empty-${stage}`}>Sin pedidos en esta etapa</div>
      ) : (
        <div className="space-y-4 pt-4 pb-6">{list.map(renderCard)}</div>
      )}
    </section>
  );
};

const MobileStageList = ({ stages, orders, activeStage, onActiveChange, renderCard }) => {
  const ref = useRef(null);
  const frame = useRef(0);
  const fromScroll = useRef(activeStage);
  const lockUntil = useRef(0);

  useEffect(() => {
    if (activeStage !== fromScroll.current) lockUntil.current = Date.now() + 900;
  }, [activeStage]);

  const onScroll = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const c = ref.current;
      if (!c || Date.now() < lockUntil.current) return;
      const top = c.getBoundingClientRect().top;
      let cur = stages[0];
      c.querySelectorAll("[data-stage]").forEach((el) => {
        if (el.getBoundingClientRect().top - top <= STICKY_OFFSET) cur = el.dataset.stage;
      });
      const atBottom = c.scrollTop + c.clientHeight >= c.scrollHeight - 4;
      const picked = c.querySelector(`[data-stage="${activeStage}"]`);
      if (atBottom && picked && picked.getBoundingClientRect().top < c.getBoundingClientRect().bottom) return;
      if (cur !== activeStage) { fromScroll.current = cur; onActiveChange(cur); }
    });
  };

  return (
    <div ref={ref} onScroll={onScroll} className="flex-1 overflow-y-auto overscroll-contain touch-pan-y px-4 pb-[calc(140px+env(safe-area-inset-bottom))]" data-testid="mobile-stage-list">
      {stages.length === 0 && (
        <div className="py-12 text-center text-zinc-400 text-sm" data-testid="mobile-no-orders">No hay pedidos con este filtro.</div>
      )}
      {stages.map((s) => (
        <StageSection key={s} stage={s} list={orders.filter((o) => o.stage === s).sort(byDue)} renderCard={renderCard} />
      ))}
    </div>
  );
};

export default function Tablero() {
  const { user } = useAuth();
  const { notifyFinished } = useFinishOrder();
  const { users } = useUsers();
  const staff = ["admin", "ventas"].includes(user?.role);
  
  const [searchParams, setSearchParams] = useSearchParams();
  const clearParam = (k) => { if (searchParams.has(k)) { const n = new URLSearchParams(searchParams); n.delete(k); setSearchParams(n, { replace: true }); } };
  const [orders, setOrders] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [dragging, setDragging] = useState(null);
  const [filterMode, setFilterMode] = useState("all");
  const [activeStage, setActiveStage] = useState("Ventas");
  const [hideEmpty, setHideEmpty] = useState(() => localStorage.getItem("pedidos_hide_empty") === "1");
  const toggleHideEmpty = () => setHideEmpty((v) => { localStorage.setItem("pedidos_hide_empty", v ? "0" : "1"); return !v; });

  const kanbanRef = useRef(null);
  const chipRowRef = useRef(null);
  const isDesktop = useIsDesktop();

  const load = () => api.get("/orders").then((r) => setOrders(r.data)).catch(() => toast.error("Error al cargar pedidos"));

  useEffect(() => {
    const filterParam = searchParams.get("filter");
    const stageParam = searchParams.get("stage");
    const pedidoParam = searchParams.get("pedido");
    if (pedidoParam) setSelectedId(pedidoParam);

    if (filterParam === "atrasados") setFilterMode("late");
    else if (filterParam === "por_vencer") setFilterMode("soon");
    else if (filterParam === "mine") setFilterMode("mine");
    else if (filterParam === "activos") setFilterMode("open");
    
    if (stageParam) {
      setActiveStage(stageParam);
      setTimeout(() => {
        const el = document.getElementById(`kanban-col-${stageParam.replace(/\s+/g, '-')}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', inline: 'start', block: window.innerWidth < 768 ? 'start' : 'nearest' });
      }, 500);
    }
  }, [searchParams]);

  useEffect(() => {
    load();
    const i = setInterval(load, 10000);
    return () => clearInterval(i);
  }, []);

  const moveTo = async (id, stage) => {
    try {
      const { data } = await api.patch(`/orders/${id}`, { stage });
      toast.success(`Movido a ${stage}`);
      if (stage === "Terminado") notifyFinished(data);
      load();
    } catch (e) { toast.error(apiError(e, "Error al mover")); }
  };

  const remove = async (id) => {
    if (!window.confirm("¿Eliminar este pedido?")) return;
    try {
      await api.delete(`/orders/${id}`);
      toast.success("Pedido archivado en el historial");
      load();
    } catch (e) { toast.error(apiError(e)); }
  };

  const lateOrders = filterOrders(orders, "late", user);
  const soonOrders = filterOrders(orders, "soon", user);
  const displayOrders = filterOrders(orders, filterMode, user);

  // Columnas dinámicas: solo etapas que tienen pedidos (en el filtro actual)
  const forcedStage = searchParams.get("stage");
  const stagesWithOrders = STAGES.filter((s) => s === forcedStage || displayOrders.some((o) => o.stage === s));
  const mobileStages = hideEmpty ? stagesWithOrders : STAGES;
  const desktopDisplayStages = hideEmpty ? stagesWithOrders : STAGES;
  const chipStages = stagesWithOrders; // chips de navegación: solo etapas con pedidos

  useEffect(() => {
    if (hideEmpty && stagesWithOrders.length && !stagesWithOrders.includes(activeStage)) setActiveStage(stagesWithOrders[0]);
  }, [hideEmpty, filterMode, orders]); // eslint-disable-line react-hooks/exhaustive-deps

  const scrollToStage = (stageName) => {
    setActiveStage(stageName);
    const el = document.getElementById(`kanban-col-${stageName.replace(/\s+/g, '-')}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', inline: 'start', block: isDesktop ? 'nearest' : 'start' });
    }
  };

  useEffect(() => {
    const row = chipRowRef.current;
    const chip = row?.querySelector(`[data-chip="${activeStage}"]`);
    if (chip) row.scrollTo({ left: chip.offsetLeft - 16, behavior: 'smooth' });
  }, [activeStage]);

  const cardFor = (o) => (
    <OrderCard key={o.id} order={o} canEdit={canWork(user, o)} canDelete={staff}
      onOpen={() => setSelectedId(o.id)} onMove={(v) => moveTo(o.id, v)}
      onDelete={() => remove(o.id)} onDragStart={() => setDragging(o.id)} />
  );

  return (
    <div className="h-full flex flex-col bg-[#09090b] overflow-hidden">
      
      <header className="px-4 md:px-8 pt-4 md:pt-6 pb-0 flex flex-col gap-2 bg-[#09090b]/80 backdrop-blur-xl z-30 shrink-0 border-b border-white/5 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:px-8" data-testid="orders-navigator">
        <div className="flex gap-3 items-center md:items-end justify-between">
          <div className="min-w-0">
            <div className="hidden md:flex text-xs uppercase tracking-[0.3em] text-zinc-400 mb-2 items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> Se actualiza solo
            </div>
            <h1 className="font-display text-2xl md:text-4xl font-light">Pedidos</h1>
          </div>
          {staff && <NewOrderDialog users={users} onCreated={load} openSignal={searchParams.get("nuevo")} onClosed={() => clearParam("nuevo")} />}
        </div>

        <div className="flex gap-2 overflow-x-auto touch-pan-x touch-pan-y scrollbar-thin pb-2">
          <button onClick={toggleHideEmpty} aria-pressed={hideEmpty} data-testid="toggle-hide-empty"
            className={`min-h-[44px] px-4 rounded-full text-sm font-medium border whitespace-nowrap flex items-center gap-1.5 transition-colors ${hideEmpty ? "bg-[#c5a572]/20 text-[#c5a572] border-[#c5a572]/50" : "bg-zinc-900 border-zinc-800 text-zinc-400"}`}>
            {hideEmpty ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />} {hideEmpty ? "Ver todas" : "Ocultar vacías"}
          </button>
          <button onClick={() => setFilterMode("all")} className={`min-h-[44px] px-4 rounded-full text-sm font-medium border whitespace-nowrap transition-colors ${filterMode === "all" ? "bg-[#c5a572]/20 text-[#c5a572] border-[#c5a572]/50" : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"}`}>
            Todos
          </button>
          <button onClick={() => setFilterMode("open")} data-testid="filter-open" className={`min-h-[44px] px-4 rounded-full text-sm font-medium border whitespace-nowrap transition-colors ${filterMode === "open" ? "bg-[#c5a572]/20 text-[#c5a572] border-[#c5a572]/50" : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"}`}>
            Activos
          </button>
          <button onClick={() => setFilterMode("mine")} className={`min-h-[44px] px-4 rounded-full text-sm font-medium border whitespace-nowrap flex items-center gap-1.5 transition-colors ${filterMode === "mine" ? "bg-blue-500/20 text-blue-400 border-blue-500/50" : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"}`}>
            <User className="w-3 h-3" /> Mis pedidos
          </button>
          <button onClick={() => setFilterMode("late")} className={`min-h-[44px] px-4 rounded-full text-sm font-medium border whitespace-nowrap flex items-center gap-1.5 transition-colors ${filterMode === "late" ? "bg-red-500/20 text-red-400 border-red-500/50" : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"}`}>
            <AlertTriangle className="w-3 h-3" /> {lateOrders.length} Atrasados
          </button>
          <button onClick={() => setFilterMode("soon")} className={`min-h-[44px] px-4 rounded-full text-sm font-medium border whitespace-nowrap flex items-center gap-1.5 transition-colors ${filterMode === "soon" ? "bg-yellow-500/20 text-yellow-400 border-yellow-500/50" : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"}`}>
            <Clock className="w-3 h-3" /> {soonOrders.length} Por vencer
          </button>
        </div>

        <div ref={chipRowRef} className="flex gap-2 overflow-x-auto touch-pan-x touch-pan-y scrollbar-thin pb-3 pt-1" data-testid="stage-chips">
          {chipStages.map((stage) => {
            const count = displayOrders.filter((o) => o.stage === stage).length;
            const isActive = activeStage === stage;
            const stageStyle = STAGE_STYLES[stage];
            return (
              <button
                key={stage}
                data-chip={stage}
                data-testid={`stage-chip-${stage}`}
                onClick={() => scrollToStage(stage)}
                className={`min-h-[44px] px-4 rounded-xl text-sm font-medium whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  isActive 
                    ? `${stageStyle.chip} shadow-sm scale-105` 
                    : "text-zinc-400 hover:text-zinc-300 bg-zinc-900/50"
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isActive ? stageStyle.bar : "bg-zinc-600"}`} />
                {stage}
                {count > 0 && (
                  <span className={`ml-1 px-1.5 rounded-full text-sm ${isActive ? "bg-white/20" : "bg-white/10"}`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {!isDesktop && mobileStages.length > 0 && <StageDots stages={mobileStages} active={activeStage} onPick={scrollToStage} />}      </header>

      {!isDesktop && (
        <MobileStageList stages={mobileStages} orders={displayOrders} activeStage={activeStage} onActiveChange={setActiveStage} renderCard={cardFor} />
      )}

      {/* ARREGLO DE SCROLL: touch-pan-x para tablets, overflow-auto en compu */}
      {isDesktop && (
      <div ref={kanbanRef} className="flex-1 overflow-x-auto overflow-y-hidden touch-pan-x touch-pan-y overscroll-x-contain kanban-scrollbar pb-4" data-testid="kanban-scroll">
        <div className="flex gap-4 px-4 md:px-8 pb-6 pt-4 h-full min-w-max">
          {desktopDisplayStages.map((stage) => {
            const list = displayOrders.filter((o) => o.stage === stage);
            const a = STAGE_STYLES[stage];
            return (
              <div 
                key={stage} 
                id={`kanban-col-${stage.replace(/\s+/g, '-')}`}
                className="w-[85vw] sm:w-[300px] md:w-[320px] flex flex-col flex-shrink-0 snap-center md:snap-align-none h-full" 
                data-testid={`kanban-col-${stage}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => { if (dragging) { moveTo(dragging, stage); setDragging(null); } }}
              >
                <div className={`hidden md:flex items-center justify-between pb-2 pt-1 border-b-2 ${a.border} shrink-0`}>
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${a.bar}`} />
                    <span className={`font-display text-sm uppercase tracking-widest ${a.text}`}>{stage}</span>
                  </div>
                  <span className="text-sm font-semibold bg-white/5 px-2 py-0.5 rounded-full text-zinc-300 font-mono">{list.length}</span>
                </div>
                
                <div className="flex-1 overflow-y-auto touch-pan-y space-y-4 pt-4 pr-1 pb-10 scrollbar-thin">
                  {list.map(cardFor)}
                  {list.length === 0 && (
                    <div className="text-sm text-zinc-400 py-6 text-center border border-dashed border-white/5 rounded-xl bg-zinc-900/20">
                      Sin pedidos en esta etapa
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      )}

      <OrderDetail order={orders.find((o) => o.id === selectedId)} users={users} onClose={() => { setSelectedId(null); clearParam("pedido"); }} onChange={load} />
    </div>
  );
}