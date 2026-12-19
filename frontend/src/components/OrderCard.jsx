import { cleanNotes } from "@/lib/orderNotes";
import { Trash2, Clock, AlertTriangle, Gem, PauseCircle } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DUE_STYLES, fileUrl, fmtDate, money, stageOptions } from "@/lib/stages";
import { ResinTag } from "@/components/ResinTag";
import { fmtDias } from "@/components/StageTimes";
import { DueBadge, Avatar, ProgressBar } from "@/components/Badges";
import { MoneyGate } from "@/lib/permissions";

export const OrderCard = ({ order: o, canEdit, canDelete, onOpen, onMove, onDelete, onDragStart }) => (
  <div
    draggable={canEdit}
    onDragStart={onDragStart}
    onClick={onOpen}
    className={`relative rounded-2xl p-5 cursor-pointer transition-all duration-300 group overflow-hidden backdrop-blur-md bg-zinc-950/60 shadow-lg hover:-translate-y-1 hover:shadow-2xl hover:bg-zinc-900/80 border ${DUE_STYLES[o.estado_entrega]?.card || 'border-white/5'}`}
    data-testid={`order-card-${o.id}`}
  >
    {/* Brillo sutil de cristal en la parte superior */}
    <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent"></div>

    {o.fotos?.length > 0 && (
      <div className="hidden md:block relative -mx-5 -mt-5 mb-4 h-32 overflow-hidden rounded-t-xl border-b border-white/5">
        <img src={fileUrl(o.fotos[0].path, o.fotos[0].url)} alt="" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" data-testid={`order-thumb-${o.id}`} />
        {o.fotos.length > 1 && (
          <span className="absolute bottom-1.5 right-1.5 text-xs px-2 py-0.5 rounded bg-black/80 backdrop-blur-md text-[#c5a572] border border-[#c5a572]/30 font-medium">
            +{o.fotos.length - 1}
          </span>
        )}
      </div>
    )}
    
    <div className="flex items-start justify-between gap-3">
      <div className="md:hidden shrink-0 relative w-16 h-16 rounded-xl overflow-hidden border border-[#c5a572]/30 bg-[#c5a572]/10 flex items-center justify-center" data-testid={`order-thumb-mobile-${o.id}`}>
        {o.fotos?.length > 0
          ? <img src={fileUrl(o.fotos[0].path, o.fotos[0].url)} alt={`Foto de ${o.cliente}`} loading="lazy" className="w-full h-full object-cover" />
          : <Gem className="w-6 h-6 text-[#c5a572]/70" aria-label="Sin foto" />}
        {o.fotos?.length > 1 && <span className="absolute bottom-0.5 right-0.5 text-[11px] leading-none px-1 py-0.5 rounded bg-black/75 text-[#e3c993]">+{o.fotos.length - 1}</span>}
      </div>
      <div className="flex-1 min-w-0">
        {/* El Folio ahora parece un sello de lujo */}
        <div className="flex items-center gap-1.5 mb-1">
          <span className="inline-block text-xs font-mono font-bold text-[#c5a572] bg-[#c5a572]/10 px-1.5 py-0.5 rounded border border-[#c5a572]/20 tracking-widest">{o.folio || "S/N"}</span>
          {o.pausa && <PauseCircle className="w-4 h-4 text-amber-400" aria-label="Pausado" data-testid={`paused-icon-${o.id}`} />}
        </div>
        <div className="font-semibold text-base md:text-sm truncate text-zinc-100">{o.cliente}</div>
        <div className="text-sm text-zinc-300 mt-0.5 line-clamp-2 leading-relaxed">{o.descripcion}</div>
        {cleanNotes(o.notas) && <div className="mt-1.5 text-sm leading-snug line-clamp-2 rounded-md bg-[#FFF9E6] text-[#5a1d16] border-l-[3px] border-[#C0392B] px-2 py-1" data-testid={`card-notes-${o.id}`}>📋 {cleanNotes(o.notas)}</div>}
      </div>
      {canDelete && (
        <button onClick={(e) => { e.stopPropagation(); onDelete(); }} className="text-zinc-400 hover:text-red-400 bg-white/5 hover:bg-red-500/20 w-11 h-11 flex items-center justify-center rounded-full md:opacity-0 group-hover:opacity-100 transition-all" data-testid={`btn-delete-${o.id}`}>
          <Trash2 className="w-4 h-4" />
        </button>
      )}
    </div>

    {o.pausa && (
      <div className="mt-3 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/40 rounded-lg px-2.5 py-1.5" data-testid={`pause-banner-${o.id}`}>
        ⏸️ Pausado en {o.pausa.etapa}: {o.pausa.motivo}
      </div>
    )}
    {o.stage === "Diseño 3D" && o.resina && <div className="mt-3"><ResinTag resina={o.resina} compact /></div>}
    {o.dias_en_etapa >= 1 && (
      <div className={`mt-2 text-xs flex items-center gap-1 ${o.dias_en_etapa >= 3 ? "text-red-300" : "text-zinc-400"}`} data-testid={`stage-days-${o.id}`}>
        ⏱ {fmtDias(o.dias_en_etapa)} en {o.stage}
      </div>
    )}
    {o.ruta ? (
      <div className="mt-3 space-y-1" data-testid={`route-progress-${o.id}`}>
        <div className="text-xs text-zinc-300 font-semibold tnum">{o.progreso}% - {o.paso_actual}</div>
        <ProgressBar value={o.progreso} />
      </div>
    ) : o.progreso > 0 && <div className="mt-3"><ProgressBar value={o.progreso} /></div>}
    
    <MoneyGate>{o.stage === "Terminado" && o.saldo > 0 && (
      <div className="mt-3 flex items-center gap-1.5 text-sm text-red-300 bg-red-950/60 backdrop-blur-md border border-red-500/40 rounded-lg px-2.5 py-1.5 shadow-inner" data-testid={`saldo-alert-${o.id}`}>
        <AlertTriangle className="w-3.5 h-3.5" /> Saldo pendiente <span className="font-bold">{money(o.saldo)}</span>
      </div>
    )}</MoneyGate>

    <div className="flex items-center justify-between gap-2 mt-3 pt-3 border-t border-white/10">
      <div className="flex items-center gap-2 min-w-0">
        {o.asignado_nombre && <Avatar name={o.asignado_nombre} />}
        {["atrasado", "por_vencer"].includes(o.estado_entrega)
          ? <DueBadge status={o.estado_entrega} testid={`due-${o.id}`} />
          : <span className="text-sm md:text-xs font-medium text-zinc-300 flex items-center gap-1 whitespace-nowrap"><Clock className="w-3 h-3 text-[#c5a572]" />{o.fecha_entrega ? fmtDate(o.fecha_entrega, { day: "numeric", month: "short" }) : "sin fecha"}</span>}
      </div>
      {canEdit && (
        <div onClick={(e) => e.stopPropagation()}>
          <Select value={o.stage} onValueChange={onMove}>
            <SelectTrigger className="h-11 w-36 bg-white/5 border-white/10 text-sm text-zinc-300 hover:bg-white/10 hover:border-[#c5a572]/50 transition-colors rounded-lg" data-testid={`stage-select-${o.id}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-zinc-950/95 backdrop-blur-xl border-[#c5a572]/30 shadow-2xl">
              {stageOptions(o, canDelete).map((s) => <SelectItem key={s} value={s} className="text-xs focus:bg-[#c5a572]/20 focus:text-[#c5a572]">{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  </div>
);