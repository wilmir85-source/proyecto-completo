import { Store, ShoppingCart, Warehouse, Plane, ShieldCheck, Wrench, PackageCheck } from "lucide-react";

export const IMPORT_TYPE = "Importación de máquinas";
const LEGACY = ["Comprada (USA)", "En Bodega USA", "En Vuelo a GT", "En Aduana (GT)", "Lista en Taller", "Entregada al Cliente"];
const ICONS = { Ventas: Store, "Comprada (USA)": ShoppingCart, "En Bodega USA": Warehouse, "En Vuelo a GT": Plane,
  "En Aduana (GT)": ShieldCheck, "Lista en Taller": Wrench, Entregado: PackageCheck, "Entregada al Cliente": PackageCheck };
const STAGE_OF = { "Lista en Taller": "Terminado", Entregado: "Entregado" };
const DAY = 86400000;

export const isImportOrder = (o) => o?.tipo_trabajo === "importacion" || o?.tipo === IMPORT_TYPE;

const reachedAt = (o, step, i) => {
  if (i === 0) return o.created_at;
  const target = step === "Comprada (USA)" ? ` a ${IMPORT_TYPE}` : STAGE_OF[step] ? ` a ${STAGE_OF[step]}` : `→ ${step}`;
  return (o.historial || []).find((x) => (x.accion || "").endsWith(target))?.fecha || null;
};

export const importSteps = (o) => {
  const steps = o.ruta || LEGACY;
  const cur = o.ruta ? o.paso ?? 0 : Math.max(LEGACY.indexOf(o.import_status || LEGACY[0]), 0);
  const delivered = o.stage === "Entregado";
  return steps.map((s, i) => ({ step: s, done: i < cur || delivered, current: i === cur && !delivered, at: i <= cur && o.ruta ? reachedAt(o, s, i) : null }));
};

export const arrivalInfo = (o) => {
  const steps = importSteps(o);
  const arrivedIdx = steps.findIndex((s) => s.step === "Lista en Taller");
  if (arrivedIdx >= 0 && (steps[arrivedIdx].done || steps[arrivedIdx].current)) return { label: "Ya llegó al taller", tone: "ok" };
  if (!o.fecha_llegada_estimada) return { label: "Sin fecha de llegada", tone: "muted" };
  const d = Math.ceil((new Date(o.fecha_llegada_estimada).setHours(23, 59, 59) - Date.now()) / DAY);
  if (d < 0) return { label: `Atrasada ${-d} ${d === -1 ? "día" : "días"}`, tone: "late" };
  if (d === 0) return { label: "Llega hoy", tone: "soon" };
  return { label: `Llega en ${d} ${d === 1 ? "día" : "días"}`, tone: d <= 3 ? "soon" : "ok" };
};

const TONES = { ok: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30", soon: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  late: "bg-red-500/15 text-red-400 border-red-500/40", muted: "bg-white/5 text-zinc-400 border-white/10" };

export const ArrivalBadge = ({ order }) => {
  const a = arrivalInfo(order);
  return <span data-testid="import-arrival-badge" className={`text-xs px-2.5 py-1 rounded-full border ${TONES[a.tone]}`}>{a.label}</span>;
};

const fmt = (iso) => new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short" });

const Dot = ({ s, size = "w-9 h-9" }) => {
  const Icon = ICONS[s.step] || Store;
  const cls = s.done ? "bg-[#c5a572] text-black border-[#c5a572]" : s.current ? "bg-[#c5a572]/40 text-[#7a5717] dark:text-[#e3c993] border-[#b8893b] ring-4 ring-[#c5a572]/40" : "bg-zinc-900 text-zinc-500 border-zinc-700";
  return <span className={`${size} shrink-0 rounded-full border-2 flex items-center justify-center ${cls}`}><Icon className="w-4 h-4" /></span>;
};

export const ImportTimeline = ({ order, compact = false }) => {
  const steps = importSteps(order);
  if (compact) {
    return (
      <div className="flex items-center w-full" data-testid={`import-timeline-compact-${order.id}`}>
        {steps.map((s, i) => (
          <div key={s.step} className={`flex items-center ${i < steps.length - 1 ? "flex-1" : ""}`} title={s.step}>
            <Dot s={s} size="w-7 h-7" />
            {i < steps.length - 1 && <span className={`flex-1 h-0.5 mx-1 ${s.done ? "bg-[#c5a572]" : "bg-zinc-700"}`} />}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div data-testid="import-timeline">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="text-xs uppercase tracking-widest text-zinc-400">Seguimiento de la importación</div>
        <ArrivalBadge order={order} />
      </div>
      <ol className="relative">
        {steps.map((s, i) => (
          <li key={s.step} className="flex gap-3 pb-4 last:pb-0 relative" data-testid={`import-step-${i}`}>
            {i < steps.length - 1 && <span className={`absolute left-[17px] top-9 bottom-0 w-0.5 ${s.done ? "bg-[#c5a572]" : "bg-zinc-800"}`} />}
            <Dot s={s} />
            <div className="pt-1.5 min-w-0">
              <div className={`text-sm ${s.current ? "text-[#c5a572] font-semibold" : s.done ? "text-zinc-200" : "text-zinc-500"}`}>
                {s.step}{s.current && " · ahora"}
              </div>
              {s.at && <div className="text-xs text-zinc-400">{fmt(s.at)}</div>}
              {s.step === "Lista en Taller" && !s.done && !s.current && order.fecha_llegada_estimada && (
                <div className="text-xs text-zinc-400">Llegada estimada: {fmt(order.fecha_llegada_estimada)}</div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
};
