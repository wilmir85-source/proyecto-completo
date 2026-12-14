export const STAGES = [
  "Ventas", "Diseño 3D", "Ceras", "Inyección", "Vulcanizado",
  "Casting", "Fabricación", "Grabado Láser", "Reparaciones", "Importación de máquinas", "Terminado", "Entregado",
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
  "Casting": "#f97316", "Fabricación": "#f59e0b", "Grabado Láser": "#ec4899", "Reparaciones": "#f43f5e", "Importación de máquinas": "#84cc16", "Terminado": "#10b981", "Entregado": "#71717a",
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
export const fmtDate = (iso, opts = { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) =>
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
// ---- Rutas fijas por tipo de trabajo (espejo de backend/core.py WORK_ROUTES) ----
export const WORK_TYPES = [
  { code: "stl", label: "Solo archivo 3D (STL)", steps: ["Ventas", "Diseño 3D", "Terminado", "Entregado"] },
  { code: "molde", label: "Molde de hule", steps: ["Ventas", "Diseño 3D", "Vulcanizado", "Terminado", "Entregado"] },
  { code: "ceras", label: "Ceras (producción)", steps: ["Ventas", "Diseño 3D", "Vulcanizado", "Inyección", "Terminado", "Entregado"] },
  { code: "fundicion", label: "Joya por fundición directa (pieza única)", steps: ["Ventas", "Diseño 3D", "Casting", "Fabricación", "Terminado", "Entregado"] },
  { code: "serie", label: "Joya en serie (producción con molde)", steps: ["Ventas", "Diseño 3D", "Vulcanizado", "Inyección", "Casting", "Fabricación", "Terminado", "Entregado"] },
  { code: "reparacion", label: "Reparación", steps: ["Ventas", "Reparaciones", "Terminado", "Entregado"] },
  { code: "grabado", label: "Grabado láser", steps: ["Ventas", "Grabado Láser", "Terminado", "Entregado"] },
  { code: "importacion", label: "Importación de máquinas", steps: ["Ventas", "Comprada (USA)", "En Bodega USA", "En Vuelo a GT", "En Aduana (GT)", "Lista en Taller", "Entregado"] },
];
const IMPORT_STEPS = ["Comprada (USA)", "En Bodega USA", "En Vuelo a GT", "En Aduana (GT)"];
export const stepStage = (s) => (IMPORT_STEPS.includes(s) ? "Importación de máquinas" : s === "Lista en Taller" ? "Terminado" : s);
export const buildRoute = (code) => WORK_TYPES.find((w) => w.code === code)?.steps || null;
export const getOrderRoute = (order) => order?.ruta || buildRoute(order?.tipo_trabajo);
export const resinOf = (code) => (code === "fundicion" ? "castable" : ["molde", "ceras", "serie"].includes(code) ? "standard" : null);

export const PAUSE_REASONS = ["Falta material", "Error en impresión 3D", "Falló fundición", "Falta piedra", "Esperando cliente", "Otro"];
export const RETURN_REASONS = ["Pieza arruinada", "Falló fundición", "Cera dañada", "Molde dañado", "Error de diseño", "Se rompió al limar"];
export const METALS = ["Oro 18k", "Oro 14k", "Oro 10k", "Plata 925", "Plata 950", "Bronce", "Cobre", "Otro"];
export const PAY_METHODS = ["Efectivo", "Transferencia", "Tarjeta", "Otro"];

// Etapas anteriores válidas para "Regresar" (sin Ventas) y la sugerida según dónde falló
export const returnOptions = (route, idx) => route.slice(0, idx).filter((s) => s !== "Ventas");
export const suggestReturn = (route, idx, motivo = "") => {
  const cur = route[idx];
  const has = (s) => route.slice(0, idx).includes(s);
  const opts = returnOptions(route, idx);
  if (cur === "Casting") {
    if (!has("Inyección")) return "Diseño 3D";
    return /molde/i.test(motivo) ? "Vulcanizado" : "Inyección";
  }
  if (cur === "Inyección") return "Vulcanizado";
  if (cur === "Vulcanizado") return "Diseño 3D";
  if (cur === "Fabricación" && has("Casting")) return "Casting";
  return opts[opts.length - 1] || null;
};

// Opciones del selector de etapa: con ruta, solo la actual y las siguientes
export const stageOptions = (order, staff) => {
  const opts = order?.ruta_etapas
    ? [...new Set(order.ruta_etapas.slice(order.paso ?? 0))]
    : STAGES;
  const canDeliver = staff && (order?.stage === "Terminado" || order?.stage === "Entregado" || !order?.ruta_etapas);
  return canDeliver ? opts : opts.filter((s) => s !== "Entregado" || s === order?.stage);
};
