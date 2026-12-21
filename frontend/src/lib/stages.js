export const STAGES = [
  "Ventas", "Diseño 3D", "Impresión", "Impreso", "Vulcanizado",
  "Ceras e Inyección", "Casting", "Limado y Terminado",
  "Reparación", "Grabado Láser", "Terminado", "Entregado", "STL Terminado",
  "Comprada (USA)", "En Bodega USA", "En Vuelo a GT", "En Aduana (GT)",
  "Lista en Taller", "Entregada al Cliente",
];

export const ORDER_TYPES = [
  "Diseño 3D", "Ceras", "Reparación", "Importación de máquinas",
  "Vulcanizado", "Grabado láser", "Fabricación",
];

export const SUBTIPOS_DISENO = [
  { value: "diseno_3d_stl", label: "Archivo STL (envío digital)" },
  { value: "diseno_3d_solo_cera", label: "Solo cera (va a Inyección)" },
  { value: "diseno_3d_molde_cera", label: "Con todo y molde (va a Inyección)" },
  { value: "diseno_3d_resina_estandar", label: "Resina estándar (solo impresión)" },
  { value: "diseno_3d_resina_casteable", label: "Resina casteable (va a Casting)" },
  { value: "diseno_3d_personalizado", label: "Personalizado para producción" },
];

export const DEPARTMENTS = STAGES.filter((s) => !["Terminado", "Entregado", "STL Terminado", "Entregada al Cliente"].includes(s));

export const STAGE_HEX = {
  "Ventas": "#0ea5e9", "Diseño 3D": "#3b82f6", "Impresión": "#6366f1", "Impreso": "#818cf8",
  "Vulcanizado": "#8b5cf6", "Ceras e Inyección": "#eab308", "Casting": "#f97316",
  "Limado y Terminado": "#f59e0b", "Reparación": "#f43f5e", "Grabado Láser": "#ec4899",
  "Terminado": "#10b981", "Entregado": "#71717a", "STL Terminado": "#10b981",
  "Comprada (USA)": "#84cc16", "En Bodega USA": "#84cc16", "En Vuelo a GT": "#84cc16",
  "En Aduana (GT)": "#84cc16", "Lista en Taller": "#84cc16", "Entregada al Cliente": "#71717a",
};

export const STAGE_STYLES = {
  "Ventas": { bar: "bg-sky-500", text: "text-sky-400", border: "border-sky-500/30", chip: "bg-sky-500/15 text-sky-400 border-sky-500/30" },
  "Diseño 3D": { bar: "bg-blue-500", text: "text-blue-400", border: "border-blue-500/30", chip: "bg-blue-500/15 text-blue-400 border-blue-500/30" },
  "Impresión": { bar: "bg-indigo-500", text: "text-indigo-400", border: "border-indigo-500/30", chip: "bg-indigo-500/15 text-indigo-400 border-indigo-500/30" },
  "Impreso": { bar: "bg-indigo-400", text: "text-indigo-300", border: "border-indigo-400/30", chip: "bg-indigo-400/15 text-indigo-300 border-indigo-400/30" },
  "Vulcanizado": { bar: "bg-violet-500", text: "text-violet-400", border: "border-violet-500/30", chip: "bg-violet-500/15 text-violet-400 border-violet-500/30" },
  "Ceras e Inyección": { bar: "bg-yellow-500", text: "text-yellow-400", border: "border-yellow-500/30", chip: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30" },
  "Casting": { bar: "bg-orange-500", text: "text-orange-400", border: "border-orange-500/30", chip: "bg-orange-500/15 text-orange-400 border-orange-500/30" },
  "Limado y Terminado": { bar: "bg-amber-500", text: "text-amber-400", border: "border-amber-500/30", chip: "bg-amber-500/15 text-amber-400 border-amber-500/30" },
  "Reparación": { bar: "bg-rose-500", text: "text-rose-400", border: "border-rose-500/30", chip: "bg-rose-500/15 text-rose-400 border-rose-500/30" },
  "Grabado Láser": { bar: "bg-pink-500", text: "text-pink-400", border: "border-pink-500/30", chip: "bg-pink-500/15 text-pink-400 border-pink-500/30" },
  "Terminado": { bar: "bg-emerald-500", text: "text-emerald-400", border: "border-emerald-500/30", chip: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
  "Entregado": { bar: "bg-zinc-500", text: "text-zinc-400", border: "border-zinc-500/30", chip: "bg-zinc-500/10 text-zinc-400 border-zinc-500/30" },
  "STL Terminado": { bar: "bg-emerald-500", text: "text-emerald-400", border: "border-emerald-500/30", chip: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
  "Importación de máquinas": { bar: "bg-lime-500", text: "text-lime-400", border: "border-lime-500/30", chip: "bg-lime-500/15 text-lime-400 border-lime-500/30" },
  "Comprada (USA)": { bar: "bg-lime-500", text: "text-lime-400", border: "border-lime-500/30", chip: "bg-lime-500/15 text-lime-400 border-lime-500/30" },
  "En Bodega USA": { bar: "bg-lime-500", text: "text-lime-400", border: "border-lime-500/30", chip: "bg-lime-500/15 text-lime-400 border-lime-500/30" },
  "En Vuelo a GT": { bar: "bg-lime-500", text: "text-lime-400", border: "border-lime-500/30", chip: "bg-lime-500/15 text-lime-400 border-lime-500/30" },
  "En Aduana (GT)": { bar: "bg-lime-500", text: "text-lime-400", border: "border-lime-500/30", chip: "bg-lime-500/15 text-lime-400 border-lime-500/30" },
  "Lista en Taller": { bar: "bg-lime-500", text: "text-lime-400", border: "border-lime-500/30", chip: "bg-lime-500/15 text-lime-400 border-lime-500/30" },
  "Entregada al Cliente": { bar: "bg-zinc-500", text: "text-zinc-400", border: "border-zinc-500/30", chip: "bg-zinc-500/10 text-zinc-400 border-zinc-500/30" },
};

export const DUE_STYLES = {
  atrasado: { label: "Atrasado", card: "border-red-500/60 bg-red-950/30 shadow-[0_0_20px_rgba(239,68,68,0.15)]", chip: "bg-red-500/15 text-red-400 border-red-500/40", dot: "bg-red-500" },
  por_vencer: { label: "Por vencer", card: "border-yellow-500/50 bg-yellow-950/20", chip: "bg-yellow-500/15 text-yellow-400 border-yellow-500/40", dot: "bg-yellow-400" },
  a_tiempo: { label: "A tiempo", card: "border-white/5", chip: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30", dot: "bg-emerald-500" },
  sin_fecha: { label: "Sin fecha", card: "border-white/5", chip: "bg-zinc-500/10 text-zinc-400 border-zinc-500/30", dot: "bg-zinc-500" },
  terminado: { label: "Terminado", card: "border-emerald-500/20", chip: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30", dot: "bg-emerald-500" },
};

export const PAY_STYLES = {
  pagado: { label: "Pagado", chip: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
  debe: { label: "Debe", chip: "bg-red-500/15 text-red-400 border-red-500/40" },
  sin_precio: { label: "Sin precio", chip: "bg-zinc-500/10 text-zinc-400 border-zinc-500/30" },
};

export const ROLE_LABELS = { admin: "Admin", ventas: "Ventas", trabajador: "Trabajador" };

export const money = (n) => `Q${Number(n || 0).toLocaleString("es", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
export const toISO = (local) => (local ? new Date(local).toISOString() : null);
export const toLocalInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const fmtDate = (iso, opts = { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) =>
  iso ? new Date(iso).toLocaleString("es", opts) : "—";

export const waPhone = (phone, cc = "") => {
  const d = (phone || "").replace(/\D/g, "");
  const c = (cc || "").replace(/\D/g, "");
  return c && d.length <= 10 && !d.startsWith(c) ? `${c}${d}` : d;
};

export const fileUrl = (path, urlDirecta) => {
  if (urlDirecta && urlDirecta.startsWith("http")) return urlDirecta;
  return `${process.env.REACT_APP_BACKEND_URL}/api/files/${path}?auth=${localStorage.getItem("jarvis_token")}`;
};

export const apiError = (e, fallback = "Ocurrió un error") => {
  const d = e?.response?.data?.detail;
  if (!d) return fallback;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => x?.msg || JSON.stringify(x)).join(" ");
  return String(d);
};

export const WORK_TYPES = [
  { code: "diseno_3d_stl", label: "Archivo STL (envío digital)", steps: ["Ventas", "Diseño 3D", "STL Terminado", "Entregado"] },
  { code: "diseno_3d_solo_cera", label: "Diseño 3D solo cera", steps: ["Ventas", "Diseño 3D", "Impresión", "Impreso", "Vulcanizado", "Ceras e Inyección", "Terminado", "Entregado"] },
  { code: "diseno_3d_molde_cera", label: "Diseño 3D molde con cera", steps: ["Ventas", "Diseño 3D", "Impresión", "Impreso", "Vulcanizado", "Ceras e Inyección", "Terminado", "Entregado"] },
  { code: "diseno_3d_resina_casteable", label: "Resina casteable", steps: ["Ventas", "Diseño 3D", "Impresión", "Impreso", "Terminado", "Entregado"] },
  { code: "diseno_3d_resina_estandar", label: "Resina estándar", steps: ["Ventas", "Diseño 3D", "Impresión", "Impreso", "Terminado", "Entregado"] },
  { code: "diseno_3d_personalizado", label: "Personalizado para producción", steps: ["Ventas", "Diseño 3D", "Impresión", "Impreso", "Casting", "Limado y Terminado", "Terminado", "Entregado"] },
  { code: "ceras", label: "Ceras", steps: ["Ventas", "Ceras e Inyección", "Terminado", "Entregado"] },
  { code: "reparacion", label: "Reparación", steps: ["Ventas", "Reparación", "Terminado", "Entregado"] },
  { code: "vulcanizado", label: "Vulcanizado", steps: ["Ventas", "Vulcanizado", "Ceras e Inyección", "Terminado", "Entregado"] },
  { code: "grabado_laser", label: "Grabado láser", steps: ["Ventas", "Grabado Láser", "Terminado", "Entregado"] },
  { code: "fabricacion", label: "Fabricación (molde existente)", steps: ["Ventas", "Ceras e Inyección", "Casting", "Limado y Terminado", "Terminado", "Entregado"] },
  { code: "importacion", label: "Importación de máquinas", steps: ["Ventas", "Comprada (USA)", "En Bodega USA", "En Vuelo a GT", "En Aduana (GT)", "Lista en Taller", "Entregada al Cliente"] },
];

const IMPORT_STEPS = ["Comprada (USA)", "En Bodega USA", "En Vuelo a GT", "En Aduana (GT)"];
export const stepStage = (s) => (IMPORT_STEPS.includes(s) ? "Importación de máquinas" : s === "Lista en Taller" ? "Terminado" : s);
export const buildRoute = (code) => WORK_TYPES.find((w) => w.code === code)?.steps || null;
export const getOrderRoute = (order) => order?.ruta || buildRoute(order?.tipo_trabajo);
export const resinOf = (code) =>
  ["diseno_3d_personalizado", "diseno_3d_resina_casteable"].includes(code) ? "castable"
  : ["diseno_3d_molde_cera", "diseno_3d_solo_cera", "diseno_3d_resina_estandar"].includes(code) ? "standard"
  : null;

export const PAUSE_REASONS = ["Falta material", "Error en impresión 3D", "Falló fundición", "Falta piedra", "Esperando cliente", "Otro"];
export const RETURN_REASONS = ["Pieza arruinada", "Falló fundición", "Cera dañada", "Molde dañado", "Error de diseño", "Se rompió al limar"];
export const METALS = ["Oro 18k", "Oro 14k", "Oro 10k", "Plata 925", "Plata 950", "Bronce", "Cobre", "Otro"];
export const PAY_METHODS = ["Efectivo", "Transferencia", "Tarjeta", "Otro"];

export const returnOptions = (route, idx) => route.slice(0, idx).filter((s) => s !== "Ventas");
export const suggestReturn = (route, idx, motivo = "") => {
  const cur = route[idx];
  const has = (s) => route.slice(0, idx).includes(s);
  const opts = returnOptions(route, idx);
  if (cur === "Casting") return has("Ceras e Inyección") ? "Ceras e Inyección" : "Impreso";
  if (cur === "Limado y Terminado") return "Casting";
  if (cur === "Ceras e Inyección") return has("Vulcanizado") ? "Vulcanizado" : "Impreso";
  if (cur === "Vulcanizado") return "Impreso";
  if (cur === "Impreso") return "Impresión";
  if (cur === "Impresión") return "Diseño 3D";
  return opts[opts.length - 1] || null;
};

export const stageOptions = (order, staff) => {
  const opts = order?.ruta_etapas
    ? [...new Set(order.ruta_etapas.slice(order.paso ?? 0))]
    : STAGES;
  const canDeliver = staff && (order?.stage === "Terminado" || order?.stage === "Entregado" || order?.stage === "Entregada al Cliente" || !order?.ruta_etapas);
  return canDeliver ? opts : opts.filter((s) => s !== "Entregado" && s !== "Entregada al Cliente");
};

// ===== FUNCIONES AUXILIARES PARA EL DASHBOARD =====
// Las consume Dashboard.jsx: filterOrders, isImport, IMPORT_FLOW,
// displayStage, stageStyleOf, BOARD_STAGES

export const IMPORT_FLOW = [
  "Comprada (USA)", "En Bodega USA", "En Vuelo a GT", "En Aduana (GT)", "Lista en Taller",
];

const IMPORT_STEPS_SET = new Set(IMPORT_FLOW);

export const isImport = (o) => {
  if (!o) return false;
  const t = String(o.tipo_trabajo || "").toLowerCase();
  if (t.includes("import")) return true;
  if (IMPORT_STEPS_SET.has(o.stage)) return true;
  if (o.stage === "Importación de máquinas") return true;
  return false;
};

export const displayStage = (o) => {
  if (!o) return "";
  if (isImport(o)) return o.paso_actual || o.stage;
  return o.stage;
};

export const stageStyleOf = (label) =>
  STAGE_STYLES[label] || STAGE_STYLES["Importación de máquinas"] || STAGE_STYLES["Ventas"];

export const BOARD_STAGES = [
  "Ventas", "Diseño 3D", "Impresión", "Impreso", "Vulcanizado",
  "Ceras e Inyección", "Casting", "Limado y Terminado",
  "Reparación", "Grabado Láser", "Terminado", "Importación de máquinas",
];

export const filterOrders = (orders = [], filter, user) => {
  const isStaff = !!user && ["admin", "ventas"].includes(user.role);
  const notDelivered = (o) =>
    !["Entregado", "Entregada al Cliente"].includes(o.stage) && !o.is_archived;

  switch (filter) {
    case "late":
      return orders.filter((o) => notDelivered(o) && o.estado_entrega === "atrasado");
    case "soon":
      return orders.filter((o) => notDelivered(o) && o.estado_entrega === "por_vencer");
    case "mine": {
      if (!user) return [];
      if (isStaff) return orders.filter(notDelivered);
      const dept = user.departamento;
      return orders.filter(
        (o) =>
          notDelivered(o) &&
          (o.asignado_a === user.id ||
            (Array.isArray(dept) ? dept.includes(o.stage) : dept === o.stage))
      );
    }
    case "open":
    default:
      return orders.filter(notDelivered);
  }
};
