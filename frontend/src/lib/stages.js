export const STAGES = [
  "Ventas", "Diseño 3D", "Impresión", "Impreso", "Ceras e Inyección", "Ceras", "Inyección", "Vulcanizado",
  "Casting", "Limado y Terminado", "Fabricación", "Grabado Láser", "Reparación", "Reparaciones", "Importación de máquinas", "Terminado", "Entregado",
];

export const ORDER_TYPES = [
  "Fabricación",
  "Diseño con molde",
  "Diseño solo cera",
  "STL",
  "Reparación",
  "Grabado",
  "Importación de máquinas",
  "Otro"
];

// ✅ NUEVO: Sub-opciones para "Diseño con molde"
export const SUBTIPOS_DISENO = [
  { value: "solo_cera", label: "Solo cera (Termina en Inyección)" },
  { value: "con_molde", label: "Con todo y molde (Termina en Inyección)" },
  { value: "resina_estandar", label: "Resina estándar (Solo impresión)" },
  { value: "resina_castable", label: "Resina castable (Va a Casting/Fundición)" }
];

export const DEPARTMENTS = STAGES.filter((s) => s !== "Terminado" && s !== "Entregado");

export const STAGE_HEX = {
  "Ventas": "#0ea5e9", "Diseño 3D": "#3b82f6", "Ceras": "#eab308", "Inyección": "#14b8a6", "Vulcanizado": "#8b5cf6",
  "Casting": "#f97316", "Fabricación": "#f59e0b", "Grabado Láser": "#ec4899", "Reparaciones": "#f43f5e", "Reparación": "#f43f5e", "Impresión": "#6366f1", "Impreso": "#818cf8", "Ceras e Inyección": "#eab308", "Limado y Terminado": "#f59e0b", "Importación de máquinas": "#84cc16", "Terminado": "#10b981", "Entregado": "#71717a",
};

export const STAGE_STYLES = {
  "Ventas": { bar: "bg-sky-500", text: "text-sky-400", border: "border-sky-500/30", chip: "bg-sky-500/15 text-sky-400 border-sky-500/30" },
  "Diseño 3D": { bar: "bg-blue-500", text: "text-blue-400", border: "border-blue-500/30", chip: "bg-blue-500/15 text-blue-400 border-blue-500/30" },
  "Ceras": { bar: "bg-yellow-500", text: "text-yellow-400", border: "border-yellow-500/30", chip: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30" },
  "Inyección": { bar: "bg-teal-500", text: "text-teal-400", border: "border-teal-500/30", chip: "bg-teal-500/15 text-teal-400 border-teal-500/30" },
  "Vulcanizado": { bar: "bg-violet-500", text: "text-violet-400", border: "border-violet-500/30", chip: "bg-violet-500/15 text-violet-400 border-violet-500/30" },
  "Casting": { bar: "bg-[#c5a572]", text: "text-orange-400", border: "border-[#c5a572]/30", chip: "bg-[#c5a572]/15 text-orange-400 border-[#c5a572]/30" },
  "Fabricación": { bar: "bg-[#c5a572]", text: "text-amber-400", border: "border-[#c5a572]/30", chip: "bg-[#c5a572]/15 text-amber-400 border-[#c5a572]/30" },
  "Grabado Láser": { bar: "bg-pink-500", text: "text-pink-400", border: "border-pink-500/30", chip: "bg-pink-500/15 text-pink-400 border-pink-500/30" },
  "Reparaciones": { bar: "bg-rose-500", text: "text-rose-400", border: "border-rose-500/30", chip: "bg-rose-500/15 text-rose-400 border-rose-500/30" },
  "Impresión": { bar: "bg-indigo-500", text: "text-indigo-400", border: "border-indigo-500/30", chip: "bg-indigo-500/15 text-indigo-400 border-indigo-500/30" },
  "Impreso": { bar: "bg-indigo-400", text: "text-indigo-300", border: "border-indigo-400/30", chip: "bg-indigo-400/15 text-indigo-300 border-indigo-400/30" },
  "Ceras e Inyección": { bar: "bg-yellow-500", text: "text-yellow-400", border: "border-yellow-500/30", chip: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30" },
  "Limado y Terminado": { bar: "bg-[#c5a572]", text: "text-amber-400", border: "border-[#c5a572]/30", chip: "bg-[#c5a572]/15 text-amber-400 border-[#c5a572]/30" },
  "Reparación": { bar: "bg-rose-500", text: "text-rose-400", border: "border-rose-500/30", chip: "bg-rose-500/15 text-rose-400 border-rose-500/30" },
  "Importación de máquinas": { bar: "bg-lime-500", text: "text-lime-400", border: "border-lime-500/30", chip: "bg-lime-500/15 text-lime-400 border-lime-500/30" },
  "Terminado": { bar: "bg-emerald-500", text: "text-emerald-400", border: "border-emerald-500/30", chip: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
  "Entregado": { bar: "bg-zinc-500", text: "text-zinc-400", border: "border-zinc-500/30", chip: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30" },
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
export const fmtDate = (iso, opts = { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }) =>
  iso ? new Date(iso).toLocaleString("es", opts) : "—";

export const waPhone = (phone, cc = "") => {
  const d = (phone || "").replace(/\D/g, "");
  const c = (cc || "").replace(/\D/g, "");
  return c && d.length <= 10 && !d.startsWith(c) ? `${c}${d}` : d;
};

export const fileUrl = (path, urlDirecta) => {
  if (urlDirecta && urlDirecta.startsWith("http")) {
    return urlDirecta;
  }
  return `${process.env.REACT_APP_BACKEND_URL}/api/files/${path}?auth=${localStorage.getItem("jarvis_token")}`;
};

export const apiError = (e, fallback = "Ocurrió un error") => {
  const d = e?.response?.data?.detail;
  if (!d) return fallback;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => x?.msg || JSON.stringify(x)).join(" ");
  return String(d);
};
// Las rutas por tipo de trabajo vienen del backend: ver lib/workRoutes.js
const IMPORT_STEPS = ["Comprada (USA)", "En Bodega USA", "En Vuelo a GT", "En Aduana (GT)"];
export const stepStage = (s) => (IMPORT_STEPS.includes(s) ? "Importación de máquinas" : ["Lista en Taller", "STL Terminado"].includes(s) ? "Terminado" : s);

export const IMPORT_STAGE = "Importación de máquinas";
export const IMPORT_FLOW = [...IMPORT_STEPS, "Lista en Taller"];
export const BOARD_STAGES = STAGES.filter((s) => s !== IMPORT_STAGE);
export const isImport = (o) => o?.tipo_trabajo === "importacion" || o?.tipo === IMPORT_STAGE;
// Etapa a mostrar: en importaciones, el paso real (Comprada, En Vuelo…) en vez de "Importación de máquinas"
export const displayStage = (o) => (isImport(o) && o.paso_actual && o.stage !== "Entregado" ? o.paso_actual : o.stage);
export const stageStyleOf = (s) => STAGE_STYLES[s] || (IMPORT_FLOW.includes(s) ? STAGE_STYLES[IMPORT_STAGE] : undefined);

// Filtros compartidos por Inicio, Pedidos y "¿Dónde se atoran?"
export const isOpen = (o) => !o.is_archived && o.stage !== "Entregado";
export const canWorkOn = (user, o) => ["admin", "ventas"].includes(user?.role) || o.asignado_a === user?.id || o.stage === user?.departamento;
export const filterOrders = (orders, mode, user) => orders.filter((o) => {
  if (mode === "all") return true;
  if (!isOpen(o)) return false;
  if (mode === "late") return o.estado_entrega === "atrasado";
  if (mode === "soon") return o.estado_entrega === "por_vencer";
  if (mode === "mine") return canWorkOn(user, o);
  return true;
});

export const PAUSE_REASONS = ["Falta material", "Error en impresión 3D", "Falló fundición", "Falta piedra", "Esperando cliente", "Otro"];
export const RETURN_REASONS = ["Pieza arruinada", "Falló fundición", "Cera dañada", "Molde dañado", "Error de diseño", "Se rompió al limar"];
export const METALS = ["Oro 18k", "Oro 14k", "Oro 10k", "Plata 925", "Plata 950", "Bronce", "Cobre", "Otro"];
export const PAY_METHODS = ["Efectivo", "Transferencia", "Tarjeta", "Otro"];

// Etapas anteriores válidas para "Regresar" (sin Ventas) y la sugerida según dónde falló
export const returnOptions = (route, idx) => route.slice(0, idx).filter((s) => s !== "Ventas");
const RETURN_TO = {
  Casting: (has, m) => (has("Ceras e Inyección") ? (/molde/i.test(m) && has("Vulcanizado") ? "Vulcanizado" : "Ceras e Inyección")
    : has("Inyección") ? (/molde/i.test(m) ? "Vulcanizado" : "Inyección") : has("Impresión") ? "Impresión" : "Diseño 3D"),
  "Limado y Terminado": (has) => (has("Casting") ? "Casting" : null),
  "Ceras e Inyección": (has) => (has("Vulcanizado") ? "Vulcanizado" : null),
  Inyección: () => "Vulcanizado",
  Vulcanizado: (has) => (has("Impreso") ? "Impreso" : "Diseño 3D"),
  Impreso: () => "Impresión",
  Impresión: () => "Diseño 3D",
  Fabricación: (has) => (has("Casting") ? "Casting" : null),
};
export const suggestReturn = (route, idx, motivo = "") => {
  const has = (s) => route.slice(0, idx).includes(s);
  const opts = returnOptions(route, idx);
  const pick = RETURN_TO[route[idx]]?.(has, motivo);
  return pick && opts.includes(pick) ? pick : opts[opts.length - 1] || null;
};

// Opciones del selector de etapa: con ruta, solo la actual y las siguientes
export const stageOptions = (order, staff) => {
  const opts = order?.ruta_etapas
    ? [...new Set(order.ruta_etapas.slice(order.paso ?? 0))]
    : STAGES;
  const canDeliver = staff && (order?.stage === "Terminado" || order?.stage === "Entregado" || !order?.ruta_etapas);
  return canDeliver ? opts : opts.filter((s) => s !== "Entregado" || s === order?.stage);
};
