export const CATEGORIES = ["Anillo", "Corona", "Arete", "Cadena", "Pulsera", "Dije", "Otro"];
export const CATEGORY_PLURAL = { Anillo: "Anillos", Corona: "Coronas", Arete: "Aretes", Cadena: "Cadenas", Pulsera: "Pulseras", Dije: "Dijes", Otro: "Otros" };
export const SUBCATS = {
  Anillo: ["Graduación niño", "Graduación adulto", "Matrimonio", "Eternity", "Clásico", "Moderno", "Otro"],
  Corona: ["Clásica", "Moderna", "Con piedra", "Sin piedra", "Otro"],
  Arete: ["Argolla", "Colgante", "Stud", "Gota", "Otro"],
  Cadena: ["Eslabón", "Serpiente", "Cordón", "Otro"],
  Pulsera: ["Rígida", "Flexible", "Con dije", "Otra"],
  Dije: ["Corazón", "Cruz", "Letra", "Animal", "Otro"],
  Otro: ["Otro"],
};
export const ALL_SUBCATS = [...new Set(Object.values(SUBCATS).flat())];
export const MOLD_METALS = ["Oro 18k", "Oro 14k", "Oro 10k", "Plata 925", "Plata 950", "Bronce", "Cobre", "Otro"];
export const ESTADOS = ["Activo", "Descontinuado", "En prueba"];
export const SORTS = [
  ["recent", "Más recientes"], ["used", "Más usados"], ["az", "Alfabético A-Z"], ["za", "Alfabético Z-A"],
  ["num_asc", "Número ascendente"], ["num_desc", "Número descendente"],
];
export const QUICK = [["recent", "Recientes"], ["used", "Más usados"], ["oro", "Solo oro"], ["plata", "Solo plata"], ["fav", "Favoritos"], ["public", "En catálogo público"]];

const norm = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Molds created before the redesign only have "tipo" (free text): infer the category from it.
export const categoryOf = (m) => {
  if (m.categoria) return m.categoria;
  const t = norm(m.tipo);
  if (!t) return "Otro";
  return CATEGORIES.find((c) => t.includes(norm(c))) || "Otro";
};
export const moldName = (m) => m.nombre || [m.tipo, m.carrera].filter(Boolean).join(" · ") || "Molde sin nombre";
export const moldDesc = (m) => m.descripcion || m.notas || "";
export const moldPhotos = (m) => [m.foto_url, ...(m.fotos || [])].filter(Boolean);

export const matchesSearch = (m, q) => {
  if (!q) return true;
  const hay = norm([m.numero, m.nombre, m.tipo, m.carrera, m.descripcion, m.notas, ...(m.tags || [])].join(" "));
  return norm(q).split(/\s+/).every((w) => hay.includes(w));
};

const DAY = 86400000;
export const applyFilters = (molds, f) => molds.filter((m) => {
  if (!matchesSearch(m, f.search)) return false;
  if (f.lib && (f.lib === "none" ? m.libreria_id : m.libreria_id !== f.lib)) return false;
  if (f.cat && categoryOf(m) !== f.cat) return false;
  if (f.sub && m.subcategoria !== f.sub) return false;
  if (f.metal && m.metal !== f.metal) return false;
  if (f.estado && (m.estado || "Activo") !== f.estado) return false;
  if (f.fav && !m.favorito) return false;
  const q = f.quick;
  if (q === "recent" && !(Date.now() - new Date(m.created_at || 0) < 30 * DAY)) return false;
  if (q === "used" && !(m.veces_usado > 0)) return false;
  if (q === "oro" && !(m.metal || "").startsWith("Oro")) return false;
  if (q === "plata" && !(m.metal || "").startsWith("Plata")) return false;
  if (q === "fav" && !m.favorito) return false;
  if (q === "public" && !m.mostrar_en_catalogo) return false;
  const day = (m.created_at || "").slice(0, 10);
  if (f.from && day < f.from) return false;
  if (f.to && day > f.to) return false;
  return true;
});

const byNum = (a, b) => (a.numero || "").localeCompare(b.numero || "", "es", { numeric: true });
const byName = (a, b) => moldName(a).localeCompare(moldName(b), "es");
export const sortMolds = (list, sort) => {
  const l = [...list];
  if (sort === "used") return l.sort((a, b) => (b.veces_usado || 0) - (a.veces_usado || 0));
  if (sort === "az") return l.sort(byName);
  if (sort === "za") return l.sort((a, b) => byName(b, a));
  if (sort === "num_asc") return l.sort(byNum);
  if (sort === "num_desc") return l.sort((a, b) => byNum(b, a));
  return l.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
};

export const EMPTY_MOLD = {
  numero: "", nombre: "", descripcion: "", categoria: "Anillo", subcategoria: "", libreria_id: "", metal: "", talla: "",
  peso: "", tipo_piedra: "", cantidad_piedras: "", tags: [], estado: "Activo", favorito: false, mostrar_en_catalogo: false, foto_url: "", fotos: [],
};

export const toForm = (m) => ({
  ...EMPTY_MOLD, ...Object.fromEntries(Object.entries(m).filter(([, v]) => v !== null && v !== undefined)),
  nombre: m.nombre ?? moldName(m), descripcion: m.descripcion ?? moldDesc(m), categoria: categoryOf(m),
  talla: m.talla ?? m.medida ?? "", peso: m.peso ?? "", cantidad_piedras: m.cantidad_piedras ?? "",
  libreria_id: m.libreria_id || "", tags: m.tags || [], fotos: m.fotos || [],
});

export const toPayload = (f) => ({
  numero: f.numero, nombre: f.nombre.trim(), descripcion: f.descripcion, categoria: f.categoria, subcategoria: f.subcategoria || "",
  libreria_id: f.libreria_id || null, metal: f.metal || "", talla: f.talla, tipo_piedra: f.tipo_piedra, tags: f.tags,
  peso: f.peso === "" ? null : parseFloat(f.peso), cantidad_piedras: f.cantidad_piedras === "" ? null : parseInt(f.cantidad_piedras, 10),
  estado: f.estado, favorito: !!f.favorito, mostrar_en_catalogo: !!f.mostrar_en_catalogo, foto_url: f.foto_url || "", fotos: f.fotos,
});

export const uploadMoldPhoto = async (api, file) => {
  const data = new FormData();
  data.append("file", file);
  const r = await api.post("/molds/upload-photo", data, { headers: { "Content-Type": "multipart/form-data" } });
  return r.data?.url;
};

export const catalogUrl = (libId) => `${window.location.origin}/catalogo${libId ? `?c=${libId}` : ""}`;
export const shareLink = async (url, title, toast) => {
  if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if (e?.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(url); toast.success("Enlace copiado", { description: url }); }
  catch { window.prompt("Copia este enlace:", url); }
};
