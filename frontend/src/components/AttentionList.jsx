import { Link } from "react-router-dom";
import { DUE_STYLES, fmtDate, displayStage } from "@/lib/stages";
import { DueBadge, StageBadge, Avatar } from "@/components/Badges";
import { Siren } from "lucide-react";

export const AttentionList = ({ orders }) => {
  const urgent = orders
    .filter((o) => ["atrasado", "por_vencer"].includes(o.estado_entrega))
    .sort((a, b) => new Date(a.fecha_entrega) - new Date(b.fecha_entrega));
  if (!urgent.length) return null;
  return (
    <div className="card-glass rounded-2xl p-6 mb-10 border border-red-500/20" data-testid="attention-list">
      <div className="flex items-center gap-2 mb-4">
        <Siren className="w-5 h-5 text-red-400" />
        <h2 className="font-display text-xl">Requieren atención</h2>
        <span className="text-xs text-zinc-400">({urgent.length})</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {urgent.slice(0, 8).map((o) => (
          <Link to={`/pedidos?pedido=${o.id}`} key={o.id} className={`flex flex-col gap-2 rounded-2xl border px-3.5 py-3 hover:bg-white/5 transition-colors ${DUE_STYLES[o.estado_entrega].card}`} data-testid={`attention-${o.id}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-base font-bold break-words leading-snug" data-testid={`attention-client-${o.id}`}>{o.cliente}</div>
                {o.descripcion && <div className="text-sm text-zinc-400 truncate">{o.descripcion}</div>}
              </div>
              <span className="text-sm font-semibold tnum whitespace-nowrap text-zinc-300 shrink-0 pt-0.5" data-testid={`attention-date-${o.id}`}>{fmtDate(o.fecha_entrega, { day: "numeric", month: "short" })}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StageBadge stage={displayStage(o)} />
              <DueBadge status={o.estado_entrega} />
              {o.asignado_nombre && <Avatar name={o.asignado_nombre} />}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
};
