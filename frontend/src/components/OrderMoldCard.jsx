import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { canSeeMolds } from "@/lib/nav";
import { ChevronRight } from "lucide-react";
import { MoldThumb } from "@/components/MoldPicker";
import { MoldeDetail } from "@/components/MoldeDetail";
import { moldName } from "@/lib/molds";

export const OrderMoldCard = ({ moldId }) => {
  const { user } = useAuth();
  const [mold, setMold] = useState(null);
  const [open, setOpen] = useState(null);
  useEffect(() => { api.get(`/molds/${moldId}`).then((r) => setMold(r.data)).catch(() => setMold(null)); }, [moldId]);
  if (!mold) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(mold.id)} data-testid="order-mold-card"
        className="w-full flex items-center gap-3 rounded-xl border border-[#c5a572]/30 bg-[#c5a572]/5 p-2 text-left hover:border-[#c5a572]/60 transition-colors">
        <MoldThumb m={mold} size="w-20 h-20" />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] uppercase tracking-widest text-zinc-400">Molde asociado</div>
          <div className="font-mono text-sm font-bold text-[#c5a572]" data-testid="order-mold-number">{mold.numero}</div>
          <div className="text-sm text-zinc-100 truncate">{moldName(mold)}</div>
          <div className="text-xs text-[#c5a572] mt-0.5">Ver ficha del molde</div>
        </div>
        <ChevronRight className="w-5 h-5 text-zinc-500 shrink-0" />
      </button>
      <MoldeDetail moldId={open} readOnly={!canSeeMolds(user)} onClose={() => setOpen(null)} onChanged={() => api.get(`/molds/${moldId}`).then((r) => setMold(r.data)).catch(() => {})} />
    </>
  );
};
