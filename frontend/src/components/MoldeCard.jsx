import { Gem, Star, Globe } from "lucide-react";
import { categoryOf, moldName, moldPhotos } from "@/lib/molds";

export const MoldeCard = ({ mold, index = 0, onOpen }) => {
  const photo = moldPhotos(mold)[0];
  const cat = categoryOf(mold);
  return (
    <button type="button" onClick={() => onOpen(mold)} data-testid={`mold-card-${mold.id}`}
      style={{ animationDelay: `${Math.min(index, 20) * 30}ms` }}
      className="group text-left rounded-2xl p-2 bg-[var(--m-surface)] border border-[var(--m-border)] hover:border-[#c5a572]/50 hover:shadow-[0_10px_34px_-12px_rgba(197,165,114,0.55)] transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 animate-in fade-in slide-in-from-bottom-2 fill-mode-both min-w-0">
      <div className="relative aspect-square rounded-xl overflow-hidden bg-[var(--m-inset)]">
        {photo
          ? <img src={photo} alt={moldName(mold)} loading="lazy" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.06]" />
          : <div className="w-full h-full flex items-center justify-center bg-[radial-gradient(circle_at_50%_40%,rgba(197,165,114,0.18),transparent_65%)]"><Gem className="w-10 h-10 text-[#c5a572]/60" strokeWidth={1.1} /></div>}
        {mold.favorito && <span className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/55 backdrop-blur flex items-center justify-center" data-testid={`mold-card-fav-${mold.id}`}><Star className="w-4 h-4 fill-[#c5a572] text-[#c5a572]" /></span>}
        {mold.mostrar_en_catalogo && <span className="absolute top-2 left-2 h-7 px-2 rounded-full bg-black/60 backdrop-blur text-[10px] text-[#e8cf9c] flex items-center gap-1" data-testid={`mold-card-public-${mold.id}`}><Globe className="w-3 h-3" /> Público</span>}
        {mold.estado && mold.estado !== "Activo" && <span className="absolute bottom-2 left-2 text-[10px] uppercase tracking-wider bg-black/65 text-zinc-100 rounded-full px-2 py-0.5">{mold.estado}</span>}
      </div>
      <div className="px-1.5 pt-2.5 pb-1 space-y-1.5 min-w-0">
        <div className="font-mono text-[11px] font-bold tracking-wider text-[var(--m-gold)] truncate" data-testid={`mold-card-number-${mold.id}`}>{mold.numero || "S/N"}</div>
        <div className="text-sm font-semibold text-[var(--m-text)] leading-snug line-clamp-2 min-h-[2.5em]">{moldName(mold)}</div>
        <div className="flex flex-wrap gap-1">
          <span className="text-[10px] font-semibold rounded-full px-2 py-0.5 bg-[#c5a572]/15 text-[var(--m-gold)]">{cat}</span>
          {mold.subcategoria && <span className="text-[10px] rounded-full px-2 py-0.5 bg-[var(--m-surface-2)] text-[var(--m-muted)] truncate max-w-full">{mold.subcategoria}</span>}
        </div>
        {mold.veces_usado > 0 && <div className="text-[11px] text-[var(--m-muted)]" data-testid={`mold-card-used-${mold.id}`}>Usado en {mold.veces_usado} pedido{mold.veces_usado === 1 ? "" : "s"}</div>}
      </div>
    </button>
  );
};
