import { useBrand } from "@/hooks/useBrand";

export const BrandMark = ({ size = "md" }) => {
  const brand = useBrand();
  const big = size === "lg";
  return (
    <div className="flex items-center gap-3" data-testid="brand-mark">
      <img src="/logo.svg" alt="" className={`${big ? "w-14 h-14" : "w-11 h-11"} object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(197,165,114,0.45)]`} data-testid="brand-logo" />
      <div className="text-left min-w-0">
        <div className={`font-display ${big ? "text-2xl" : "text-base"} font-semibold leading-tight truncate text-gold-gradient`} data-testid="brand-name">{brand.nombre || "Mundo de Joyas"}</div>
        <div className="text-xs uppercase tracking-[0.18em] whitespace-nowrap text-[#7a5717] dark:text-cyan-400/80 mt-0.5">Jarvis · IA 24/7</div>
      </div>
    </div>
  );
};
