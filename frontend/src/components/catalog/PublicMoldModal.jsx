import { useEffect, useState } from "react";
import { X, MessageCircle, FileText, Gem, ChevronLeft, ChevronRight } from "lucide-react";
import { QuoteForm } from "@/components/catalog/QuoteForm";

const noSave = { onContextMenu: (e) => e.preventDefault(), onDragStart: (e) => e.preventDefault(), draggable: false };

export const ProtectedImg = ({ src, alt, className }) => (
  <div className={`relative select-none ${className}`} {...noSave}>
    <img src={src} alt={alt} loading="lazy" {...noSave} className="w-full h-full object-cover pointer-events-none" />
    <div className="absolute inset-0" />
  </div>
);

const waLink = (num, m, negocio) => `https://wa.me/${num}?text=${encodeURIComponent(
  `Hola ${negocio || "Mundo de Joyas"}, me interesa el diseño: ${m.nombre} (Categoría: ${m.categoria}). ¿Podrían darme más información y cotización?`)}`;

export const PublicMoldModal = ({ mold, whatsapp, negocio, onClose }) => {
  const [i, setI] = useState(0);
  const [quote, setQuote] = useState(false);
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [onClose]);
  const fotos = mold.fotos;
  const nav = (d) => setI((x) => (x + d + fotos.length) % fotos.length);
  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-6 animate-in fade-in duration-300" onClick={onClose} data-testid="public-mold-modal">
      <div className="relative w-full sm:max-w-5xl max-h-[94dvh] overflow-y-auto overscroll-contain rounded-t-[28px] sm:rounded-[28px] bg-[#0f0d0a] border border-[#c5a572]/30 shadow-[0_40px_120px_-30px_rgba(197,165,114,0.35)] grid md:grid-cols-[1.15fr_1fr] animate-in slide-in-from-bottom-6 duration-500" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="absolute top-3 right-3 z-20 w-11 h-11 rounded-full bg-black/60 backdrop-blur border border-white/10 text-white flex items-center justify-center hover:border-[#c5a572]/60" data-testid="btn-public-modal-close"><X className="w-5 h-5" /></button>
        <div className="relative bg-black md:min-h-[560px]">
          <div className="aspect-square md:aspect-auto md:absolute md:inset-0">
            {fotos.length ? <ProtectedImg src={fotos[i]} alt={mold.nombre} className="w-full h-full" />
              : <div className="w-full h-full flex items-center justify-center"><Gem className="w-16 h-16 text-[#c5a572]/40" strokeWidth={1} /></div>}
          </div>
          {fotos.length > 1 && <>
            <button type="button" onClick={() => nav(-1)} aria-label="Foto anterior" className="absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/50 backdrop-blur text-white flex items-center justify-center" data-testid="btn-public-photo-prev"><ChevronLeft className="w-5 h-5" /></button>
            <button type="button" onClick={() => nav(1)} aria-label="Foto siguiente" className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/50 backdrop-blur text-white flex items-center justify-center" data-testid="btn-public-photo-next"><ChevronRight className="w-5 h-5" /></button>
            <div className="absolute bottom-3 inset-x-0 flex justify-center gap-1.5">{fotos.map((_, k) => <span key={k} className={`h-1.5 rounded-full transition-[width,background-color] ${k === i ? "w-6 bg-[#c5a572]" : "w-1.5 bg-white/40"}`} />)}</div>
          </>}
        </div>
        <div className="p-6 sm:p-9 flex flex-col">
          {quote ? <QuoteForm mold={mold} onClose={() => setQuote(false)} /> : (
            <div className="flex flex-col h-full animate-in fade-in duration-300">
              <div className="text-[10px] uppercase tracking-[0.32em] text-[#c5a572]" data-testid="public-modal-category">{mold.categoria}{mold.subcategoria ? ` · ${mold.subcategoria}` : ""}</div>
              <h2 className="font-display text-4xl sm:text-5xl leading-[1.05] mt-3 text-[#f4efe6]" data-testid="public-modal-name">{mold.nombre}</h2>
              <div className="w-14 h-px bg-[#c5a572] my-6" />
              <p className="text-[#f4efe6]/70 leading-relaxed text-base">{mold.descripcion || "Un diseño de nuestro taller, fabricado a mano y personalizado a tu medida. Escríbenos y te asesoramos en metal, piedra y grabado."}</p>
              <div className="mt-auto pt-10 flex flex-col sm:flex-row gap-3">
                {whatsapp && <a href={waLink(whatsapp, mold, negocio)} target="_blank" rel="noreferrer" className="flex-1 min-h-[56px] rounded-full bg-[#1f9d55] hover:bg-[#22b05f] text-white font-semibold flex items-center justify-center gap-2 transition-colors" data-testid="btn-public-whatsapp"><MessageCircle className="w-5 h-5" /> Consultar por WhatsApp</a>}
                <button type="button" onClick={() => setQuote(true)} className="flex-1 min-h-[56px] rounded-full font-semibold text-[#23180a] bg-gradient-to-r from-[#f0d391] via-[#d2ab62] to-[#b08033] hover:brightness-110 flex items-center justify-center gap-2 transition-[filter]" data-testid="btn-public-quote"><FileText className="w-5 h-5" /> Solicitar cotización</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
