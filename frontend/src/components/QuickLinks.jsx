import { Link } from "react-router-dom";
import { Home, Plane } from "lucide-react";
import { STAGES, stageStyleOf, stepStage, isOpen } from "@/lib/stages";
import { useWorkRoutes } from "@/lib/workRoutes";
import { useAuth } from "@/context/AuthContext";
import { canSeeImports } from "@/lib/nav";

const FALLBACK = ["Ventas", "Diseño 3D", "Ceras e Inyección", "Casting", "Terminado"];
const pill = "shrink-0 min-h-[44px] px-4 rounded-full border text-sm font-semibold whitespace-nowrap inline-flex items-center gap-2 transition-colors active:scale-[0.97]";

export const QuickLinks = ({ orders = [] }) => {
  const { user } = useAuth();
  const { types } = useWorkRoutes();
  const used = new Set(types.flatMap((t) => t.steps.map(stepStage)));
  const stages = STAGES.filter((s) => s !== "Entregado" && s !== "Importación de máquinas" && (used.size ? used.has(s) : FALLBACK.includes(s)));
  const count = (s) => orders.filter((o) => isOpen(o) && o.stage === s).length;
  return (
    <nav className="-mx-4 md:mx-0 px-4 md:px-0 flex gap-2 overflow-x-auto touch-pan-x scrollbar-thin pb-1" aria-label="Accesos directos" data-testid="quick-links">
      <Link to="/" className={`${pill} bg-[#c5a572]/20 text-[#c5a572] border-[#c5a572]/50`} data-testid="quick-link-inicio"><Home className="w-4 h-4" />Principal</Link>
      {canSeeImports(user) && (
        <Link to="/importaciones" className={`${pill} bg-lime-500/10 text-lime-400 border-lime-500/30`} data-testid="quick-link-importaciones"><Plane className="w-4 h-4" />Importaciones</Link>
      )}
      {stages.map((s) => (
        <Link key={s} to={`/pedidos?stage=${encodeURIComponent(s)}`} className={`${pill} ${stageStyleOf(s)?.chip || "bg-zinc-800/60 text-zinc-300 border-zinc-700"}`} data-testid={`quick-link-${s}`}>
          {s}<span className="tnum text-xs opacity-80">{count(s)}</span>
        </Link>
      ))}
    </nav>
  );
};
