import { Link } from "react-router-dom";
import { Hourglass, ChevronRight } from "lucide-react";
import { STAGE_STYLES, displayStage, isOpen, stageStyleOf } from "@/lib/stages";

export const fmtDias = (d) => (d == null ? "—" : d < 1 ? `${Math.max(Math.round(d * 24), 0)} h` : `${d} d`);

export const StageTimes = ({ order }) => {
  const rows = order.tiempo_etapas || [];
  if (!rows.length) return null;
  const max = Math.max(...rows.map((r) => r.dias), 0.1);
  return (
    <div data-testid="stage-times">
      <div className="text-xs uppercase tracking-widest text-zinc-400 mb-3">Tiempo por etapa</div>
      <div className="space-y-2.5">
        {rows.map((r) => (
          <div key={r.etapa} data-testid={`stage-time-${r.etapa}`}>
            <div className="flex justify-between text-sm mb-1">
              <span className={r.actual ? "text-[#e3c993] font-semibold" : "text-zinc-300"}>{r.etapa}{r.actual && " (en curso)"}</span>
              <span className="font-mono text-zinc-200">{fmtDias(r.dias)}</span>
            </div>
            <div className="h-2 rounded-full bg-white/5 overflow-hidden">
              <div className={`h-full rounded-full ${STAGE_STYLES[r.etapa]?.bar || "bg-zinc-500"}`} style={{ width: `${Math.max((r.dias / max) * 100, 3)}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const avg = (xs) => Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10;

export const StuckBoard = ({ orders }) => {
  const active = orders.filter((o) => isOpen(o) && o.dias_en_etapa != null && o.stage !== "Terminado");
  if (!active.length) return null;
  const byStage = Object.entries(active.reduce((m, o) => ({ ...m, [displayStage(o)]: [...(m[displayStage(o)] || []), o.dias_en_etapa] }), {}))
    .map(([etapa, ds]) => ({ etapa, prom: avg(ds), n: ds.length })).sort((a, b) => b.prom - a.prom);
  const top = active.filter((o) => o.dias_en_etapa >= 0.5).sort((a, b) => b.dias_en_etapa - a.dias_en_etapa).slice(0, 5);
  const max = Math.max(...byStage.map((s) => s.prom), 0.1);
  return (
    <section className="card-glass p-5 md:p-7" data-testid="stuck-board">
      <div className="flex items-center gap-2 mb-5">
        <Hourglass className="w-5 h-5 text-[#c5a572]" />
        <h2 className="font-display text-2xl text-stone-900 dark:text-white">¿Dónde se atoran los pedidos?</h2>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-3">
          <div className="text-xs uppercase tracking-widest text-zinc-400">Días promedio en la etapa actual</div>
          {byStage.map((s) => (
            <div key={s.etapa} data-testid={`stuck-stage-${s.etapa}`}>
              <div className="flex justify-between text-sm mb-1"><span className="text-zinc-200">{s.etapa} <span className="text-zinc-400">· {s.n} pedido(s)</span></span><span className="font-mono font-semibold text-zinc-100">{fmtDias(s.prom)}</span></div>
              <div className="h-2.5 rounded-full bg-white/5 overflow-hidden"><div className={`h-full rounded-full ${stageStyleOf(s.etapa)?.bar || "bg-zinc-500"}`} style={{ width: `${Math.max((s.prom / max) * 100, 4)}%` }} /></div>
            </div>
          ))}
        </div>
        <div className="space-y-1">
          <div className="text-xs uppercase tracking-widest text-zinc-400 mb-2">Más tiempo detenidos</div>
          {top.map((o) => (
            <Link key={o.id} to={`/pedidos?pedido=${o.id}`} data-testid={`stuck-order-${o.id}`} className="flex items-center gap-3 p-3 -mx-3 rounded-2xl min-h-[56px] hover:bg-white/5">
              <span className="font-mono text-sm text-[#e3c993] w-14 shrink-0">{fmtDias(o.dias_en_etapa)}</span>
              <span className="flex-1 min-w-0"><span className="block text-sm font-semibold truncate text-zinc-100">{o.cliente}</span><span className="block text-xs text-zinc-400">{o.folio} · en {displayStage(o)}{o.pausa ? " · ⏸️ pausado" : ""}</span></span>
              <ChevronRight className="w-5 h-5 text-zinc-500" />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
};
