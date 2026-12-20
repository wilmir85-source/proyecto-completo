import { Link } from "react-router-dom";
import { STAGES, stageStyleOf } from "@/lib/stages";
import { useAuth } from "@/context/AuthContext";
import { canSeeImports } from "@/lib/nav";

const pill = "shrink-0 px-3 py-1.5 rounded-full border text-xs font-semibold whitespace-nowrap inline-flex items-center transition-colors active:scale-[0.97]";
const gold = "bg-[#c5a572]/20 text-[#c5a572] border-[#c5a572]/50";
const stage = (s, label = s) => STAGES.includes(s) && { key: s, label, to: `/pedidos?stage=${encodeURIComponent(s)}`, cls: stageStyleOf(s)?.chip };

export const QuickLinks = () => {
  const { user } = useAuth();
  const items = [
    { key: "inicio", label: "Principal", to: "/", cls: gold },
    { key: "pedidos", label: "Pedidos", to: "/pedidos", cls: gold },
    stage("Ventas"),
    stage("Ceras e Inyección", "Ceras"),
    canSeeImports(user) && { key: "importaciones", label: "Importaciones", to: "/importaciones", cls: stageStyleOf("Importación de máquinas")?.chip },
    stage("Diseño 3D"),
    stage("Casting"),
    stage("Terminado"),
  ].filter(Boolean);
  return (
    <nav className="-mx-4 md:mx-0 px-4 md:px-0 flex gap-2 overflow-x-auto touch-pan-x scrollbar-thin pb-1" aria-label="Accesos directos" data-testid="quick-links">
      {items.map((i) => (
        <Link key={i.key} to={i.to} className={`${pill} ${i.cls || "bg-zinc-800/60 text-zinc-300 border-zinc-700"}`} data-testid={`quick-link-${i.key}`}>{i.label}</Link>
      ))}
    </nav>
  );
};
