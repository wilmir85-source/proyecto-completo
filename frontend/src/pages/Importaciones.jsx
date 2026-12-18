import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useUsers } from "@/hooks/useUsers";
import { OrderDetail } from "@/components/OrderDetail";
import { ImportTimeline, ArrivalBadge, isImportOrder, importSteps } from "@/components/ImportTimeline";
import { Plane } from "lucide-react";
import { atWorkshop } from "@/components/ArrivalNotice";

const sortKey = (o) => o.fecha_llegada_estimada || "9999";
const curStep = (o) => importSteps(o).find((s) => s.current)?.step || "Entregado";

const ImportCard = ({ o, onOpen }) => (
  <button onClick={() => onOpen(o.id)} data-testid={`import-card-${o.id}`}
    className="w-full text-left card-glass rounded-2xl p-5 border border-white/5 hover:border-[#c5a572]/40 transition-colors space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm text-[#c5a572]">{o.folio}</span>
          <span className="font-medium truncate">{o.cliente}</span>
        </div>
        <div className="text-sm text-zinc-400 truncate">{o.descripcion}{o.proveedor ? ` · ${o.proveedor}` : ""}</div>
      </div>
      <div className="flex flex-wrap gap-2 justify-end">
        {atWorkshop(o) && !o.aviso_llegada_at && <span className="text-xs px-2.5 py-1 rounded-full border bg-emerald-500/15 text-emerald-400 border-emerald-500/40" data-testid={`import-pending-notice-${o.id}`}>Falta avisar al cliente</span>}
        <ArrivalBadge order={o} />
      </div>
    </div>
    <ImportTimeline order={o} compact />
    <div className="flex justify-between text-xs text-zinc-400">
      <span>Ahora: <span className="text-zinc-200">{curStep(o)}</span></span>
      {o.fecha_llegada_estimada && <span>Llegada estimada: {new Date(o.fecha_llegada_estimada).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" })}</span>}
    </div>
  </button>
);

export default function Importaciones() {
  const { users } = useUsers();
  const [orders, setOrders] = useState([]);
  const [showDone, setShowDone] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const load = () => api.get("/orders").then((r) => setOrders(r.data.filter(isImportOrder)));
  useEffect(() => { load(); }, []);

  const active = orders.filter((o) => o.stage !== "Entregado").sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  const done = orders.filter((o) => o.stage === "Entregado");
  const count = (steps) => active.filter((o) => steps.includes(curStep(o))).length;
  const stats = [["En camino", count(["Comprada (USA)", "En Bodega USA", "En Vuelo a GT"])], ["En aduana", count(["En Aduana (GT)"])],
    ["En el taller", count(["Lista en Taller"])]];

  return (
    <div className="p-5 md:p-12 max-w-5xl">
      <header className="mb-8">
        <div className="text-xs uppercase tracking-[0.3em] text-zinc-400 mb-3">USA → Guatemala</div>
        <h1 className="font-display text-4xl font-light">Importaciones</h1>
        <p className="text-sm text-zinc-400 mt-2">Cada máquina en camino, dónde va y cuándo llega. Toca una para ver su detalle.</p>
      </header>
      <div className="grid grid-cols-3 gap-3 mb-8" data-testid="import-stats">
        {stats.map(([l, n]) => (
          <div key={l} className="card-glass rounded-2xl p-4 border border-white/5">
            <div className="text-3xl font-display text-[#c5a572]">{n}</div>
            <div className="text-xs uppercase tracking-widest text-zinc-400 mt-1">{l}</div>
          </div>
        ))}
      </div>
      {active.length === 0 && (
        <div className="card-glass rounded-2xl p-10 text-center text-zinc-400" data-testid="imports-empty">
          <Plane className="w-8 h-8 mx-auto mb-3" />No hay importaciones en curso.
        </div>
      )}
      <div className="space-y-4" data-testid="imports-list">{active.map((o) => <ImportCard key={o.id} o={o} onOpen={setSelectedId} />)}</div>
      {done.length > 0 && (
        <div className="mt-10">
          <button onClick={() => setShowDone((v) => !v)} className="text-sm text-[#c5a572] hover:underline" data-testid="toggle-imports-done">
            {showDone ? "Ocultar" : "Ver"} entregadas ({done.length})
          </button>
          {showDone && <div className="space-y-4 mt-4">{done.map((o) => <ImportCard key={o.id} o={o} onOpen={setSelectedId} />)}</div>}
        </div>
      )}
      <OrderDetail 
        key={selectedId + "-" + (orders.find((o) => o.id === selectedId)?.stage || "")} 
        order={orders.find((o) => o.id === selectedId)} 
        users={users} 
        onClose={() => setSelectedId(null)} 
        onChange={load} 
      />
    </div>
  );
}
