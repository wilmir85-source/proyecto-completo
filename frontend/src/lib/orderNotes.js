const ROUTE_TAG = /\[RUTA:[^\]]*\]\n?/g;
const KV = /^\s*([A-Za-zÁÉÍÓÚÑáéíóúñ/ .]{2,24}):\s*(.+)$/;

export const cleanNotes = (notas) => (notas || "").replace(ROUTE_TAG, "").trim();

// Separa líneas "Clave: valor" de las notas libres.
export const parseNotes = (notas) => {
  const fields = [];
  const free = [];
  cleanNotes(notas).split(/\n+/).forEach((line) => {
    const m = line.match(KV);
    if (m) fields.push([m[1].trim(), m[2].trim()]); else if (line.trim()) free.push(line.trim());
  });
  return { fields, free: free.join("\n") };
};

export const CLIENT_SPEC_FIELDS = [["metal", "Metal"], ["piedra", "Piedra"], ["cantidad_piedras", "Cantidad de piedras"],
  ["medida_talla", "Medida / talla"], ["peso_metal", "Peso (g)"], ["grabado", "Grabado"]];
