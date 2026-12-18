import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { ORDER_TYPES, METALS, PAY_METHODS, toISO, toLocalInput, apiError, stageOptions, stepStage } from "@/lib/stages";
import { useWorkRoutes } from "@/lib/workRoutes";
import { useFinishOrder } from "@/components/FinishOrderDialog";
import { DeadlineProgressBar } from "@/components/DeadlineProgressBar";
import { ProgressBar } from "@/components/Badges";
import { MoneyGate } from "@/lib/permissions";

const ROUTE_TAG_RX = /\[RUTA:[^\]]*\]\n?/g;
const cleanNotes = (n) => (n || "").replace(ROUTE_TAG_RX, "").trim();

const Label = ({ children }) => <div className="text-xs uppercase tracking-widest text-zinc-400 mb-1.5">{children}</div>;
const sel = "flex h-12 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm text-zinc-200";

// Seguimiento interno de importaciones viejas (sin tipo de trabajo)
const IMPORT_STAGES = ["Comprada (USA)", "En Bodega USA", "En Vuelo a GT", "En Aduana (GT)", "Lista en Taller", "Entregada al Cliente"];

const TEXT_FIELDS = [
  ["peso_metal", "Peso metal (g)", "number", "Ej. 4.5"], ["piedra", "Tipo de piedra", "text", "Ej. Zirconia"],
  ["cantidad_piedras", "Cantidad de piedras", "number", "Ej. 12"], ["medida_talla", "Medida / talla", "text", "Ej. Talla 7 o 17mm"],
  ["grabado", "Grabado", "text", "Texto a grabar"], ["correo_cliente", "Correo del cliente", "email", "cliente@correo.com"],
];

const BlurField = ({ order, k, label, type, ph, patch }) => (
  <div>
    <Label>{label}</Label>
    <Input type={type} step="any" defaultValue={order[k] ?? ""} placeholder={ph} className="bg-zinc-900 border-zinc-800"
      onBlur={(e) => {
        const raw = e.target.value;
        const v = type === "number" ? (raw === "" ? null : k === "cantidad_piedras" ? parseInt(raw, 10) : parseFloat(raw)) : raw;
        if (v !== (order[k] ?? (type === "number" ? null : ""))) patch({ [k]: v }, `${label} actualizado`);
      }} data-testid={`work-field-${k}`} />
  </div>
);

const WorkTypeSelect = ({ order, patch }) => {
  const routes = useWorkRoutes();
  const current = routes.byCode(order.tipo_trabajo);
  const isNew = routes.types.some((t) => t.code === order.tipo_trabajo);
  return (
    <select value={order.tipo_trabajo || ""} data-testid="work-tipo-trabajo"
      onChange={(e) => e.target.value && window.confirm("Esto fija la ruta de departamentos del pedido. ¿Continuar?") && patch({ tipo_trabajo: e.target.value }, "Ruta asignada")}
      className={sel}>
      {!order.tipo_trabajo && <option value="">Sin tipo definido</option>}
      {order.tipo_trabajo && !isNew && <option value={order.tipo_trabajo}>{current?.label || order.tipo_trabajo} (ruta manual)</option>}
      {routes.groups.map((g) => (g.group
        ? <optgroup key={g.group} label={g.group}>{routes.types.filter((t) => t.group === g.group).map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}</optgroup>
        : <option key={g.code} value={g.code}>{g.label}</option>))}
    </select>
  );
};

// Etapa actual: solo la cadena del tipo de trabajo del pedido (desde la etapa actual hacia adelante)
const routeStageOptions = (order, staff) => {
  if (!order.ruta || order.tipo_trabajo === "importacion") return stageOptions(order, staff).map((s) => [s, s]);
  const seen = new Set();
  const canDeliver = staff && ["Terminado", "Entregado"].includes(order.stage);
  return order.ruta.slice(order.paso ?? 0).map((step) => [stepStage(step), step])
    .filter(([v]) => (v !== "Entregado" || canDeliver || v === order.stage) && !seen.has(v) && seen.add(v));
};

const StaffFields = ({ order, users, patch }) => {
  const routes = useWorkRoutes();
  const showGrabado = routes.byCode(order.tipo_trabajo)?.grabado;
  return (
  <>
    <div className="col-span-2">
      <Label>Tipo de trabajo / Producto final</Label>
      <WorkTypeSelect order={order} patch={patch} />
    </div>
    <div className="col-span-2 sm:col-span-1">
      <Label>Categoría</Label>
      <select value={order.tipo || "Fabricación"} onChange={(e) => patch({ tipo: e.target.value }, `Categoría: ${e.target.value}`)} className={sel}>
        {ORDER_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
    </div>
    <div className="col-span-2 sm:col-span-1">
      <Label>Asignar trabajador</Label>
      <select value={order.asignado_a || ""} onChange={(e) => patch({ asignado_a: e.target.value || null }, "Asignación actualizada")} className={sel}>
        <option value="">Sin asignar</option>
        {users?.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </select>
    </div>
    <div className="col-span-2">
      <Label>Fecha de entrega estimada</Label>
      <Input type="datetime-local" defaultValue={toLocalInput(order.fecha_entrega)} className="bg-zinc-900 border-zinc-800"
        onBlur={(e) => e.target.value !== toLocalInput(order.fecha_entrega) && patch({ fecha_entrega: toISO(e.target.value) }, "Fecha actualizada")} />
    </div>
    <div className="col-span-2 sm:col-span-1">
      <Label>Metal</Label>
      <select value={order.metal || ""} onChange={(e) => patch({ metal: e.target.value }, "Metal actualizado")} className={sel} data-testid="work-field-metal">
        <option value="">Sin metal</option>
        {[...new Set([...METALS, order.metal].filter(Boolean))].map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
    </div>
    {TEXT_FIELDS.map(([k, l, t, ph]) => <div key={k} className="col-span-2 sm:col-span-1"><BlurField order={order} k={k} label={l} type={t} ph={ph} patch={patch} /></div>)}
    {showGrabado && (
      <div className="col-span-2 bg-amber-500/5 border border-amber-500/30 rounded-xl p-3 space-y-2">
        <label className="flex items-center gap-3 cursor-pointer min-h-[44px]" data-testid="work-requiere-grabado-label">
          <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors shrink-0 ${order.requiere_grabado ? "bg-amber-500 border-amber-500" : "border-zinc-600"}`}
            onClick={() => patch({ requiere_grabado: !order.requiere_grabado, notas_grabado: !order.requiere_grabado ? order.notas_grabado : null }, "Grabado actualizado")}>
            {order.requiere_grabado && <span className="text-black text-xs font-bold">✓</span>}
          </div>
          <span className="text-sm text-zinc-200">Requiere grabado láser</span>
        </label>
        {order.requiere_grabado && (
          <Textarea placeholder="Texto, fuente, ubicación del grabado" rows={2} className="bg-zinc-900 border-zinc-800" data-testid="work-notas-grabado"
            defaultValue={order.notas_grabado || ""}
            onBlur={(e) => e.target.value !== (order.notas_grabado || "") && patch({ notas_grabado: e.target.value || null }, "Notas de grabado actualizadas")} />
        )}
      </div>
    )}
    <MoneyGate>
      <div className="col-span-2 sm:col-span-1">
        <Label>Método de pago del anticipo</Label>
        <select value={order.metodo_pago_anticipo || ""} onChange={(e) => patch({ metodo_pago_anticipo: e.target.value || null }, "Método actualizado")} className={sel}>
          <option value="">Sin definir</option>
          {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
    </MoneyGate>
  </>
  );
};

const ManualProgress = ({ order, patch }) => {
  const [progreso, setProgreso] = useState(order.progreso || 0);
  const timer = useRef(null);
  return (
    <>
      <div className="flex justify-between mb-1"><Label>Progreso manual</Label><span className="text-xs font-mono text-amber-400">{progreso}%</span></div>
      <Slider value={[progreso]} max={100} step={5} onValueChange={([v]) => setProgreso(v)}
        onValueCommit={([v]) => { clearTimeout(timer.current); timer.current = setTimeout(() => v !== order.progreso && patch({ progreso: v }, `Progreso ${v}%`), 700); }} />
    </>
  );
};

export const OrderWork = ({ order, staff, users, onChange }) => {
  const { notifyFinished } = useFinishOrder();
  const patch = async (body, msg) => {
    try {
      const { data } = await api.patch(`/orders/${order.id}`, body);
      toast.success(msg);
      if (body.stage === "Terminado") notifyFinished(data);
      onChange(data);
    } catch (e) { toast.error(apiError(e)); }
  };
  const legacyImport = !order.ruta && order.tipo === "Importación de máquinas";
  const importIdx = IMPORT_STAGES.indexOf(order.import_status);
  const nextImport = staff && legacyImport ? IMPORT_STAGES[importIdx + 1] : null;

  return (
    <div className="grid grid-cols-2 gap-3" data-testid="order-work">
      {order.stage === "Ceras e Inyección" && cleanNotes(order.notas) && (
        <div className="col-span-2 rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-3" data-testid="ceras-notas-banner">
          <div className="text-xs uppercase tracking-widest text-amber-500 mb-1.5">Notas del pedido</div>
          <div className="text-base text-amber-100 whitespace-pre-line leading-relaxed font-medium">{cleanNotes(order.notas)}</div>
        </div>
      )}
      <div className="col-span-2">
        {staff ? (
          <>
            <Label>Etapa actual {order.ruta && "(solo hacia adelante)"}</Label>
            <select value={order.stage} onChange={(e) => patch({ stage: e.target.value }, `Movido a ${e.target.value}`)} className={sel} data-testid="work-stage-select">
              {routeStageOptions(order, staff).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </>
        ) : (
          <div className="flex items-center gap-2 bg-zinc-900/60 border border-zinc-800 rounded-xl px-4 py-3" data-testid="work-stage-readonly">
            <span className="text-xs uppercase tracking-widest text-zinc-500">Etapa actual:</span>
            <span className="text-sm font-semibold text-zinc-200">{order.stage}</span>
            {order.ruta && <span className="text-xs text-zinc-500 ml-auto">{order.paso_actual} → {order.siguiente_paso || "Terminado"}</span>}
          </div>
        )}
      </div>

      {(order.proveedor || order.costo_estimado != null || order.fecha_llegada_estimada) && (
        <div className="col-span-2 grid grid-cols-3 gap-2 bg-blue-950/20 border border-blue-900/50 p-3 rounded-lg text-sm" data-testid="import-info">
          <div><Label>Proveedor</Label><div className="text-zinc-200">{order.proveedor || "—"}</div></div>
          <MoneyGate><div><Label>Costo estimado</Label><div className="text-zinc-200">{order.costo_estimado != null ? `Q ${Number(order.costo_estimado).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—"}</div></div></MoneyGate>
          <div><Label>Llegada estimada</Label><div className="text-zinc-200">{order.fecha_llegada_estimada ? new Date(order.fecha_llegada_estimada).toLocaleDateString("es") : "—"}</div></div>
        </div>
      )}

      {legacyImport && (
        <div className="col-span-2 bg-blue-950/20 border border-blue-900/50 p-3 rounded-lg">
          <Label>Seguimiento del paquete (interno)</Label>
          <select value={order.import_status || ""} onChange={(e) => patch({ import_status: e.target.value }, `Importación: ${e.target.value}`)} className={sel} data-testid="work-import-status">
            {!order.import_status && <option value="" disabled>Sin iniciar (en Ventas)</option>}
            {IMPORT_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          {nextImport && (
            <button type="button" onClick={() => patch({ import_status: nextImport }, `Importación: ${nextImport}`)} data-testid="btn-advance-import"
              className="mt-3 w-full min-h-[48px] rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-semibold transition-colors">
              Avanzar paquete a {nextImport}
            </button>
          )}
        </div>
      )}

      {staff ? <StaffFields order={order} users={users} patch={patch} /> : (
        <div className="col-span-2 text-sm text-zinc-300">Trabajador: {order.asignado_nombre || "Sin asignar"}</div>
      )}

      <div className="col-span-2 mt-2" data-testid="work-progress">
        {order.ruta ? (
          <>
            <div className="flex justify-between mb-1"><Label>Progreso automático</Label><span className="text-xs font-mono text-amber-400" data-testid="work-progress-value">{order.progreso}% - {order.paso_actual}</span></div>
            <ProgressBar value={order.progreso} />
          </>
        ) : <ManualProgress key={order.progreso} order={order} patch={patch} />}
        <DeadlineProgressBar fecha_entrega={order.fecha_entrega} progreso={order.progreso} stage={order.stage} />
      </div>

    </div>
  );
};
