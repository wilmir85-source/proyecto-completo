import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Image as ImageIcon, Camera, X, Route, AlertCircle } from "lucide-react";
import { uploadOrderPhotos } from "@/components/OrderPhotos";
import { toast } from "sonner";
import { STAGES, ORDER_TYPES, SUBTIPOS_DISENO, toISO, apiError } from "@/lib/stages";
import { buildRoute, upsertRouteNota } from "@/components/OrderWork";
import { SimpleSelect, UserSelect } from "@/components/Selects";

const EMPTY = { 
  cliente: "", 
  telefono_cliente: "", 
  descripcion: "", 
  stage: "Ventas", 
  precio: "", 
  anticipo: "", 
  fecha_entrega: "", 
  notas: "", 
  asignado_a: "", 
  metal: "", 
  peso_metal: "", 
  piedra: "", 
  tipo: "Fabricación",
  sub_tipo_3d: "", // ✅ NUEVO
  es_castable: false
};

const inp = "bg-zinc-900 border-zinc-800";
const photoBtn = "flex items-center justify-center gap-2 min-h-[52px] text-sm font-medium text-zinc-300 border border-dashed border-white/15 rounded-xl px-3 cursor-pointer hover:border-[#c5a572]/50 hover:text-amber-400 active:scale-[0.98] transition-all";

// ✅ Tipos que requieren campos de joyería (metal, peso, piedra)
const TIPOS_JOYERIA = ["Fabricación", "Diseño con molde"];
// ✅ Subtipos de 3D que requieren campos de joyería
const SUBTIPOS_JOYERIA = ["resina_castable"];

export const NewOrderDialog = ({ users, onCreated, openSignal, onClosed }) => {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (openSignal) setOpen(true); }, [openSignal]);
  const [form, setForm] = useState(EMPTY);
  const [photos, setPhotos] = useState([]);
  const previews = useMemo(() => photos.map((f) => URL.createObjectURL(f)), [photos]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);
  const [saving, setSaving] = useState(false);
  const [clients, setClients] = useState([]);
  useEffect(() => { if (open) api.get("/clients").then((r) => setClients(r.data)).catch(() => {}); }, [open]);
  
  const addPhotos = (e) => {
    const files = [...(e.target.files || [])];
    if (files.length) setPhotos((ps) => [...ps, ...files]);
    e.target.value = "";
  };
  
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));
  
  const pickClient = (e) => {
    const name = e.target.value;
    const c = clients.find((x) => x.nombre.toLowerCase() === name.toLowerCase());
    setForm((f) => ({ ...f, cliente: name, telefono_cliente: c?.telefono || f.telefono_cliente }));
  };

  // ✅ Calcular ruta en vivo
  const rutaPreview = useMemo(() => {
    return buildRoute(form.tipo, form.es_castable, form.sub_tipo_3d || undefined);
  }, [form.tipo, form.es_castable, form.sub_tipo_3d]);

  // ✅ Determinar si debe mostrar campos de joyería
  const mostrarCamposJoyeria = useMemo(() => {
    if (form.tipo === "Fabricación") return true;
    if (form.tipo === "Diseño con molde") {
      return SUBTIPOS_JOYERIA.includes(form.sub_tipo_3d);
    }
    return false;
  }, [form.tipo, form.sub_tipo_3d]);

  // ✅ Determinar si debe mostrar selector de subtipo
  const mostrarSubtipo = form.tipo === "Diseño con molde";

  // ✅ Validación: si es "Diseño con molde", sub_tipo_3d es obligatorio
  const subtipoRequerido = mostrarSubtipo && !form.sub_tipo_3d;

  const create = async () => {
    if (!form.cliente || !form.descripcion) return toast.error("Completa cliente y descripción");
    if (subtipoRequerido) return toast.error("Selecciona qué se entrega al cliente (Solo cera / Con molde / Resina)");
    
    const anticipo = parseFloat(form.anticipo) || 0;
    const precio = parseFloat(form.precio) || 0;
    if (anticipo > 0 && precio <= 0) return toast.error("Pon el precio total para registrar un anticipo");
    if (anticipo > precio) return toast.error("El anticipo no puede ser mayor al precio");
    
    setSaving(true);
    try {
      const match = clients.find((x) => x.nombre.toLowerCase() === form.cliente.trim().toLowerCase());
      const { anticipo: _a, ...rest } = form;
      const notasConRuta = upsertRouteNota(rest.notas || "", rutaPreview);
      
      const { data } = await api.post("/orders", {
        ...rest, 
        precio, 
        peso_metal: parseFloat(form.peso_metal) || null, 
        fecha_entrega: toISO(form.fecha_entrega), 
        asignado_a: form.asignado_a || null, 
        cliente_id: match?.id || null,
        es_castable: form.es_castable,
        sub_tipo_3d: form.sub_tipo_3d || undefined, // ✅ NUEVO
        notas: notasConRuta,
      });
      
      if (anticipo > 0) await api.post(`/orders/${data.id}/abonos`, { monto: anticipo, nota: "Anticipo" });
      const subidas = photos.length ? await uploadOrderPhotos(data.id, photos) : 0;
      toast.success(`Pedido ${data.folio || ""} creado${subidas ? ` con ${subidas} foto(s)` : ""}`.replace("  ", " "));
      setOpen(false); 
      onClosed?.(); 
      setForm(EMPTY); 
      setPhotos([]);
      onCreated();
    } catch (e) { 
      toast.error(apiError(e, "Error al crear")); 
    }
    setSaving(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) onClosed?.(); }}>
      <DialogTrigger asChild>
        <Button className="bg-amber-600 hover:bg-[#c5a572] text-black font-medium" data-testid="btn-new-order">
          <Plus className="w-4 h-4 mr-1" /> Nuevo pedido
        </Button>
      </DialogTrigger>
      <DialogContent className="z-[100] bg-zinc-950 border-zinc-800 w-[calc(100vw-1.5rem)] max-w-lg max-h-[88dvh] overflow-y-auto overscroll-contain rounded-2xl p-4 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] [&>*]:min-w-0" data-testid="new-order-dialog">
        <DialogHeader>
          <DialogTitle className="font-display">Nuevo pedido</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-3 mt-2">
          {/* DATOS BÁSICOS (siempre visibles) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input placeholder="Cliente" list="clients-datalist" value={form.cliente} onChange={pickClient} className={inp} data-testid="input-order-cliente" />
            <datalist id="clients-datalist">{clients.map((c) => <option key={c.id} value={c.nombre} />)}</datalist>
            <Input placeholder="Teléfono cliente" value={form.telefono_cliente} onChange={set("telefono_cliente")} className={inp} data-testid="input-order-telefono" />
          </div>
          
          <Input placeholder="Descripción (anillo oro 18k, grabado, etc.)" value={form.descripcion} onChange={set("descripcion")} className={inp} data-testid="input-order-descripcion" />
          
          {/* SELECTORES DE TIPO */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SimpleSelect value={form.stage} onChange={set("stage")} options={STAGES} testid="select-order-stage" />
            <SimpleSelect value={form.tipo} onChange={set("tipo")} options={ORDER_TYPES} testid="select-order-tipo" />
          </div>

          {/* ✅ NUEVO: Selector de subtipo (solo aparece si es "Diseño con molde") */}
          {mostrarSubtipo && (
            <div className="bg-zinc-900/50 border border-[#c5a572]/30 rounded-xl p-3 space-y-2">
              <div className="text-xs uppercase tracking-widest text-[#c5a572] font-bold flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" />
                ¿Qué se entrega al cliente? (obligatorio)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SUBTIPOS_DISENO.map((st) => (
                  <button
                    key={st.value}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, sub_tipo_3d: st.value }))}
                    className={`text-left px-3 py-2.5 rounded-lg border-2 transition text-xs ${
                      form.sub_tipo_3d === st.value
                        ? "bg-[#c5a572] text-black border-[#c5a572] font-bold"
                        : "bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-[#c5a572]/50"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              {subtipoRequerido && (
                <p className="text-[10px] text-amber-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  Las medidas del diseño dependen de esta selección
                </p>
              )}
            </div>
          )}

          {/* RUTA DEL PEDIDO (siempre visible, se actualiza en vivo) */}
          <div className="p-3 bg-zinc-900/30 border border-[#c5a572]/20 rounded-xl">
            <div className="flex items-center gap-2 mb-2">
              <Route className="w-4 h-4 text-[#c5a572]" />
              <span className="text-xs uppercase tracking-widest text-[#c5a572] font-bold">Ruta del pedido</span>
            </div>
            <div className="flex flex-wrap gap-1.5 items-center">
              {rutaPreview.map((stage, i) => (
                <div key={stage} className="flex items-center gap-1.5">
                  <span className={`text-xs px-2 py-1 rounded-md ${i === 0 ? 'bg-emerald-900/40 text-emerald-400 border border-emerald-700/50' : i === rutaPreview.length - 1 ? 'bg-[#c5a572]/20 text-[#c5a572] border border-[#c5a572]/40' : 'bg-zinc-800 text-zinc-300 border border-zinc-700'}`}>
                    {stage}
                  </span>
                  {i < rutaPreview.length - 1 && <span className="text-zinc-600 text-xs">→</span>}
                </div>
              ))}
            </div>
          </div>

          {/* ✅ CAMPOS DE JOYERÍA (solo si aplica) */}
          {mostrarCamposJoyeria && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-zinc-900/30 border border-[#c5a572]/20 rounded-xl p-3">
              <div>
                <div className="text-xs uppercase tracking-widest text-zinc-400 mb-1">Metal</div>
                <Input placeholder="oro 18k..." value={form.metal} onChange={set("metal")} className={inp} data-testid="input-order-metal" />
              </div>
              <div>
                <div className="text-xs uppercase tracking-widest text-zinc-400 mb-1">Peso metal (g)</div>
                <Input type="number" step="0.01" placeholder="Peso" value={form.peso_metal} onChange={set("peso_metal")} className={inp} data-testid="input-order-peso" />
              </div>
              <div>
                <div className="text-xs uppercase tracking-widest text-zinc-400 mb-1">Tipo de piedra</div>
                <Input placeholder="piedra" value={form.piedra} onChange={set("piedra")} className={inp} data-testid="input-order-piedra" />
              </div>
            </div>
          )}

          {/* PRECIO Y ANTICIPO (siempre visibles) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input type="number" placeholder="Precio total" value={form.precio} onChange={set("precio")} className={inp} data-testid="input-order-precio" />
            <Input type="number" placeholder="Anticipo" value={form.anticipo} onChange={set("anticipo")} className={inp} data-testid="input-order-anticipo" />
          </div>
          
          {/* FECHA Y ASIGNACIÓN (siempre visibles) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs uppercase tracking-widest text-zinc-400">
              Fecha de entrega estimada
              <Input type="datetime-local" value={form.fecha_entrega} onChange={set("fecha_entrega")} className={`${inp} mt-1`} data-testid="input-order-fecha" />
            </label>
            <label className="text-xs uppercase tracking-widest text-zinc-400">
              Asignar joyero / trabajador
              <UserSelect users={users} value={form.asignado_a} onChange={set("asignado_a")} testid="select-order-asignado" className="mt-1" />
            </label>
          </div>
          
          <Input placeholder="Notas (opcional)" value={form.notas} onChange={set("notas")} className={inp} data-testid="input-order-notas" />
          
          {/* FOTOS (siempre visibles) */}
          <div className="space-y-2">
            <div className="text-xs uppercase tracking-widest text-zinc-400">
              Fotos de la joya {photos.length > 0 && `(${photos.length})`}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className={photoBtn} data-testid="btn-new-order-camera">
                <Camera className="w-5 h-5" /> Tomar foto
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={addPhotos} data-testid="input-new-order-camera" />
              </label>
              <label className={photoBtn} data-testid="btn-new-order-gallery">
                <ImageIcon className="w-5 h-5" /> Elegir de galería
                <input type="file" accept="image/*" multiple className="hidden" onChange={addPhotos} data-testid="input-new-order-photos" />
              </label>
            </div>
            {photos.length > 0 && (
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2" data-testid="new-order-photo-previews">
                {previews.map((u, i) => (
                  <div key={u} className="relative">
                    <img src={u} alt={`Foto ${i + 1}`} className="aspect-square w-full object-cover rounded-lg border border-white/10" />
                    <button type="button" onClick={() => setPhotos((ps) => ps.filter((_, j) => j !== i))} aria-label="Quitar foto" data-testid={`btn-remove-new-photo-${i}`}
                      className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-black/80 text-white flex items-center justify-center border border-white/20">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          
          <Button onClick={create} disabled={saving || subtipoRequerido} className="w-full bg-amber-600 hover:bg-[#c5a572] text-black" data-testid="btn-create-order">
            {saving ? (photos.length ? "Guardando y subiendo fotos..." : "Guardando...") : "Crear pedido"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
