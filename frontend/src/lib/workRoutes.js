import { useEffect, useState } from "react";
import { api } from "@/lib/api";

// Mapa de rutas por tipo de trabajo: viene de backend/core.py WORK_ROUTES (/api/work-routes)
let cache = null;
let pending = null;
const EMPTY = { types: [], legacy: [], stage_depts: {} };

export const loadWorkRoutes = () => {
  if (cache) return Promise.resolve(cache);
  pending = pending || api.get("/work-routes").then((r) => (cache = r.data)).catch(() => { pending = null; return EMPTY; });
  return pending;
};

export const useWorkRoutes = () => {
  const [data, setData] = useState(cache || EMPTY);
  useEffect(() => { if (!cache) loadWorkRoutes().then(setData); }, []);
  const all = [...data.types, ...data.legacy];
  return {
    ...data,
    byCode: (code) => all.find((t) => t.code === code) || null,
    groups: data.types.filter((t) => !t.group || data.types.find((x) => x.group === t.group) === t),
  };
};

export const GROUP_3D = "Diseño 3D";

export const stageDepts = (stage, map = cache?.stage_depts || {}) => (stage ? [stage, ...(map[stage] || [])] : []);
