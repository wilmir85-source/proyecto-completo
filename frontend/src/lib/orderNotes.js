const TAGS = [/\[RUTA:[^\]]*\]/g, /\[PAUSADO[^\]]*\]:[^\n]*/g, /\[REANUDADO[^\]]*\]/g, /\[REPETIR\]:[^\n]*/g, /\[ANTICIPO_OBLIGATORIO\]:[^\n]*/g];
const KV = /^\s*([A-Za-zÁÉÍÓÚÑáéíóúñ/ .]{2,24}):\s*(.+)$/;

export const cleanNotes = (notas) => TAGS.reduce((t, rx) => t.replace(rx, ""), notas || "").split("\n").map((l) => l.trim()).filter(Boolean).join("\n");

export const routeOf = (order) => {
  if (order.ruta?.length) return order.ruta;
  const m = [...(order.notas || "").matchAll(/\[RUTA:\s*([^\]]+)\]/g)].pop();
  const steps = m ? m[1].split(">").map((x) => x.trim()).filter(Boolean) : [];
  return steps.length >= 2 ? steps : null;
};

// Separa líneas "Clave: valor" de las notas libres.
export const parseNotes = (notas) => {
  const fields = [];
  const free = [];
  cleanNotes(notas).split("\n").forEach((line) => {
    const m = line.match(KV);
    if (m) fields.push([m[1].trim(), m[2].trim()]); else if (line) free.push(line);
  });
  return { fields, free: free.join("\n") };
};

export const CLIENT_SPEC_FIELDS = [["metal", "Metal"], ["piedra", "Piedra"], ["cantidad_piedras", "Cantidad de piedras"],
  ["medida_talla", "Medida / talla"], ["peso_metal", "Peso (g)"], ["grabado", "Grabado"]];
