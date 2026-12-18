import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Image as ImageIcon, Camera, X } from "lucide-react";
import { uploadOrderPhotos } from "@/components/OrderPhotos";
import { RouteChain } from "@/components/RouteChain";
import { ResinTag } from "@/components/ResinTag";
import { toast } from "sonner";
import { METALS, PAY_METHODS, toISO, apiError } from "@/lib/stages";
import { useWorkRoutes, GROUP_3D } from "@/lib/workRoutes";
import { UserSelect } from "@/components/Selects";
import { MoldPicker } from "@/components/MoldPicker";

const EMPTY = {
  cliente: "", telefono_cliente: "", correo_cliente: "", descripcion: "", metal: "", peso_metal: "", piedra: "", cantidad_piedras: "",
  medida_talla: "", grabado: "", tipo_trabajo: "", precio: "", anticipo: "", metodo_pago_anticipo: "", fecha_entrega: "", asignado_a: "", notas: "",
  proveedor: "", costo_estimado: "", fecha_llegada_estimada: "", grupo: "", requiere_grabado: false, notas_grabado: "",
};
const inp = "bg-zinc-900 border-zinc-800";
const selCls = "w-full h-12 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-base text-zinc-200";
const photoBtn = "flex items-center justify-center gap-2 min-h-[52px] text-sm font-medium text-zinc-300 border border-dashed border-white/15 rounded-xl px-3 cursor-pointer hover:border-[#c5a572]/50 hover:text-amber-400 active:scale-[0.98] transition-all";

const Group = ({ title, children }) => (
  <fieldset className="space-y-3 border-t border-[#c5a572]/20 pt-4">
    <legend className="text-xs uppercase tracking-[0.2em] text-[#c5a572] pr-2">{title}</legend>
    {children}
  </fieldset>
);
const Field = ({ label, children }) => <label className="block text-xs text-zinc-400 space-y-1"><span>{label}</span>{children}</label>;
const num = (v, int = false) => (v === "" || v == null ? null : int ? parseInt(v, 10) : parseFloat(v));
const opt = (v) => (v && String(v).trim() ? String(v).trim() : null);

const Photos = ({ photos, setPhotos }) => {
  const previews = useMemo(() => photos.map((f) => URL.createObjectURL(f)), [photos]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);
  const add = (e) => { const fs = [...(e.target.files || [])]; if (fs.length) setPhotos((ps) => [...ps, ...fs]); e.target.value = ""; };
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <label className={photoBtn} data-testid="btn-new-order-camera"><Camera className="w-5 h-5" /> Tomar foto
          <input type="file" accept="image/*" capture="environment" className="hidden" onChange={add} data-testid="input-new-order-camera" /></label>
        <label className={photoBtn} data-testid="btn-new-order-gallery"><ImageIcon className="w-5 h-5" /> Elegir de galería
          <input type="file" accept="image/*" multiple className="hidden" onChange={add} data-testid="input-new-order-photos" /></label>
      </div>
      {photos.length > 0 && (
        <div className="grid grid-cols-4 sm:grid-cols-5 gap-2" data-testid="new-order-photo-previews">
          {previews.map((u, i) => (
            <div key={u} className="relative">
              <img src={u} alt={`Foto ${i + 1}`} className="aspect-square w-full object-cover rounded-lg border border-white/10" />
              <button type="button" onClick={() => setPhotos((ps) => ps.filter((_, j) => j !== i))} aria-label="Quitar foto" data-testid={`btn-remove-new-photo-${i}`}
                className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-black/80 text-white flex items-center justify-center border border-white/20"><X className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

const RoutePreview = ({ type }) => {
  const steps = type?.steps;
  if (!steps) return <div className="text-sm text-zinc-400 bg-white/5 rounded-xl p-3" data-testid="route-preview-empty">Elige el tipo de trabajo para ver la ruta.</div>;
  return (
    <div className="space-y-2 bg-black/20 border border-[#c5a572]/25 rounded-xl p-3" data-testid="route-preview">
      <RouteChain steps={steps} testid="route-preview-chain" />
      {type.resina && <ResinTag resina={type.resina} compact />}
    </div>
  );
};

export const NewOrderDialog = ({ users, onCreated, openSignal, onClosed }) => {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (openSignal) setOpen(true); }, [openSignal]);
  const [form, setForm] = useState(EMPTY);
  const [photos, setPhotos] = useState([]);
  const [moldeId, setMoldeId] = useState("");
  const [saving, setSaving] = useState(false);
  const [clients, setClients] = useState([]);
  useEffect(() => { if (open) api.get("/clients").then((r) => setClients(r.data)).catch(() => {}); }, [open]);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));
  
  const pickClient = (e) => {
    const name = e.target.value;
    const c = clients.find((x) => x.nombre.toLowerCase() === name.toLowerCase());
    setForm((f) => ({ ...f, cliente: name, telefono_cliente: c?.telefono || f.telefono_cliente, correo_cliente: c?.email || f.correo_cliente }));
  };

  const routes = useWorkRoutes();
  const type = routes.byCode(form.tipo_trabajo);
  const subtypes = routes.types.filter((t) => t.group === GROUP_3D);
  const pickGroup = (e) => {
    const v = e.target.value;
    setForm((f) => ({ ...f, grupo: v, tipo_trabajo: v === GROUP_3D ? "" : v, requiere_grabado: false, notas_grabado: "" }));
  };

  const create = async () => {
    if (!form.cliente || !form.descripcion) return toast.error("Completa cliente y descripción");
    if (!form.tipo_trabajo) return toast.error(form.grupo === GROUP_3D ? "Elige el tipo de Diseño 3D" : "Elige el tipo de trabajo");
    const anticipo = num(form.anticipo) || 0;
    const precio = num(form.precio) || 0;
    if (anticipo > 0 && precio <= 0) return toast.error("Pon el precio total para registrar un anticipo");
    if (anticipo > precio) return toast.error("El anticipo no puede ser mayor al precio");
    
    setSaving(true);
    try {
      const match = clients.find((x) => x.nombre.toLowerCase() === form.cliente.trim().toLowerCase());
      const { data } = await api.post("/orders", {
        cliente: form.cliente.trim(), descripcion: form.descripcion.trim(), telefono_cliente: form.telefono_cliente, notas: form.notas,
        tipo_trabajo: form.tipo_trabajo, tipo: type?.categoria || (form.tipo_trabajo === "importacion" ? "Importación de máquinas" : "Fabricación"), stage: "Ventas",
        metal: form.metal, piedra: form.piedra, peso_metal: num(form.peso_metal), cantidad_piedras: num(form.cantidad_piedras, true),
        correo_cliente: opt(form.correo_cliente), medida_talla: opt(form.medida_talla), grabado: opt(form.grabado),
        metodo_pago_anticipo: anticipo > 0 ? opt(form.metodo_pago_anticipo) : null, precio, anticipo,
        fecha_entrega: toISO(form.fecha_entrega), asignado_a: form.asignado_a || null, cliente_id: match?.id || null,
        ...(type?.grabado ? { requiere_grabado: form.requiere_grabado, notas_grabado: form.notas_grabado || null } : {}),
        ...(form.tipo_trabajo === "importacion" ? { proveedor: opt(form.proveedor), costo_estimado: num(form.costo_estimado),
          fecha_llegada_estimada: form.fecha_llegada_estimada ? toISO(`${form.fecha_llegada_estimada}T12:00`) : null } : {}),
      });
      if (moldeId) await api.post(`/molds/${moldeId}/use`, { order_id: data.id }).catch(() => toast.warning("No se pudo asociar el molde"));
      setMoldeId("");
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
      <DialogContent className="z-[100] bg-zinc-950 border-zinc-800 w-[calc(100vw-1.5rem)] max-w-xl max-h-[88dvh] overflow-y-auto overscroll-contain rounded-2xl p-4 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] [&>*]:min-w-0" data-testid="new-order-dialog">
        <DialogHeader><DialogTitle className="font-display text-2xl">Nuevo pedido</DialogTitle></DialogHeader>
        <div className="space-y-5 mt-1">
          <Group title="Datos del cliente">
            <Input placeholder="Cliente" list="clients-datalist" value={form.cliente} onChange={pickClient} className={inp} data-testid="input-order-cliente" />
            <datalist id="clients-datalist">{clients.map((c) => <option key={c.id} value={c.nombre} />)}</datalist>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input type="tel" placeholder="Teléfono" value={form.telefono_cliente} onChange={set("telefono_cliente")} className={inp} data-testid="input-order-telefono" />
              <Input type="email" placeholder="Correo (opcional) · cliente@correo.com" value={form.correo_cliente} onChange={set("correo_cliente")} className={inp} data-testid="input-order-correo" />
            </div>
          </Group>

          <Group title="Datos de la joya">
            <Textarea placeholder="Descripción (anillo de compromiso, solitario, etc.)" rows={3} value={form.descripcion} onChange={set("descripcion")} className={inp} data-testid="input-order-descripcion" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select value={form.metal} onChange={set("metal")} className={selCls} aria-label="Metal" data-testid="input-order-metal">
                <option value="">Metal (opcional)</option>
                {METALS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <Input type="number" step="0.01" inputMode="decimal" placeholder="Peso (g) · ej. 4.5" value={form.peso_metal} onChange={set("peso_metal")} className={inp} data-testid="input-order-peso" />
              <Input placeholder="Tipo de piedra · ej. Zirconia" value={form.piedra} onChange={set("piedra")} className={inp} data-testid="input-order-piedra" />
              <Input type="number" min="0" inputMode="numeric" placeholder="Cantidad de piedras · ej. 12" value={form.cantidad_piedras} onChange={set("cantidad_piedras")} className={inp} data-testid="input-order-cantidad-piedras" />
              <Input placeholder="Medida / talla · ej. Talla 7 o 17mm" value={form.medida_talla} onChange={set("medida_talla")} className={inp} data-testid="input-order-medida" />
              <Input placeholder="Grabado (opcional) · texto" value={form.grabado} onChange={set("grabado")} className={inp} data-testid="input-order-grabado" />
            </div>
            <MoldPicker value={moldeId} onChange={setMoldeId} />
          </Group>

          <Group title="Tipo de trabajo">
            <select value={form.grupo} onChange={pickGroup} className={selCls} aria-label="Tipo de trabajo / Producto final" data-testid="select-order-tipo-trabajo">
              <option value="">Elige el tipo de trabajo…</option>
              {routes.groups.map((t) => <option key={t.group || t.code} value={t.group || t.code}>{t.group || t.label}</option>)}
            </select>
            {form.grupo === GROUP_3D && (
              <select value={form.tipo_trabajo} onChange={set("tipo_trabajo")} className={selCls} aria-label="Tipo de Diseño 3D" data-testid="select-order-subtipo-3d">
                <option value="">Elige el tipo de Diseño 3D…</option>
                {subtypes.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
              </select>
            )}
            <RoutePreview type={type} />
            {type?.grabado && (
              <div className="bg-amber-500/5 border border-amber-500/30 rounded-xl p-3 space-y-3" data-testid="grabado-section">
                <label className="flex items-center gap-3 cursor-pointer min-h-[44px]" data-testid="label-requiere-grabado">
                  <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors shrink-0 ${form.requiere_grabado ? "bg-amber-500 border-amber-500" : "border-zinc-600"}`}
                    onClick={() => setForm((f) => ({ ...f, requiere_grabado: !f.requiere_grabado, notas_grabado: !f.requiere_grabado ? f.notas_grabado : "" }))}>
                    {form.requiere_grabado && <span className="text-black text-xs font-bold">✓</span>}
                  </div>
                  <input type="checkbox" className="sr-only" checked={form.requiere_grabado} readOnly data-testid="check-requiere-grabado" />
                  <span className="text-sm text-zinc-200">Requiere grabado láser</span>
                </label>
                {form.requiere_grabado && (
                  <div>
                    <label className="block text-xs text-red-400 mb-1.5">⚠ Notas de grabado (texto, fuente, ubicación)</label>
                    <Textarea placeholder="Ej: Texto a grabar, fuente Arial, interior del anillo" rows={2} value={form.notas_grabado}
                      onChange={set("notas_grabado")} className="bg-zinc-900 border-red-900/50 focus:border-red-500/50" data-testid="input-notas-grabado" />
                  </div>
                )}
              </div>
            )}
            {form.tipo_trabajo === "importacion" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-blue-950/20 border border-blue-900/50 rounded-xl p-3" data-testid="import-fields">
                <div className="sm:col-span-2 text-xs uppercase tracking-[0.2em] text-[#c5a572]">📦 Datos de la importación</div>
                <Field label="Proveedor">
                  <Input placeholder="Ej. Rio Grande, Amazon USA" value={form.proveedor} onChange={set("proveedor")} className={inp} data-testid="input-import-proveedor" />
                </Field>
                <Field label="Costo estimado (Q)">
                  <Input type="number" step="0.01" inputMode="decimal" placeholder="Ej. 8500.00" value={form.costo_estimado} onChange={set("costo_estimado")} className={inp} data-testid="input-import-costo" />
                </Field>
                <Field label="Fecha estimada de llegada">
                  <Input type="date" value={form.fecha_llegada_estimada} onChange={set("fecha_llegada_estimada")} className={inp} data-testid="input-import-llegada" />
                </Field>
                <div className="text-xs text-zinc-400 self-end pb-2">La máquina se describe arriba en «Descripción».</div>
              </div>
            )}
            {form.tipo_trabajo === "fabricacion" && (
              <div className="bg-amber-500/10 border-2 border-amber-500/60 rounded-xl p-4" data-testid="fabricacion-notas-section">
                <div className="text-xs uppercase tracking-[0.2em] text-amber-500 mb-2">Especificaciones de producción</div>
                <Textarea
                  placeholder="Especificar cantidad y estilo de cada pieza (ej: 3 anillos estilo A, 2 anillos estilo B)"
                  rows={4}
                  value={form.notas}
                  onChange={set("notas")}
                  className="bg-zinc-900/60 border-amber-600/40 focus:border-amber-500/70 text-amber-100 placeholder:text-amber-700/60 text-base leading-relaxed"
                  data-testid="input-fabricacion-notas"
                />
                <p className="text-xs text-amber-600/80 mt-2">Este texto aparecerá en grande en el panel del trabajador de Ceras e Inyección.</p>
              </div>
            )}
          </Group>

          <Group title="Precios">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input type="number" inputMode="decimal" placeholder="Precio total" value={form.precio} onChange={set("precio")} className={inp} data-testid="input-order-precio" />
              <Input type="number" inputMode="decimal" placeholder="Anticipo" value={form.anticipo} onChange={set("anticipo")} className={inp} data-testid="input-order-anticipo" />
              <select value={form.metodo_pago_anticipo} onChange={set("metodo_pago_anticipo")} className={selCls} aria-label="Método de pago del anticipo" data-testid="select-order-metodo-pago">
                <option value="">Método de pago</option>
                {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          </Group>

          <Group title="Logística">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Fecha de entrega estimada">
                <Input type="datetime-local" value={form.fecha_entrega} onChange={set("fecha_entrega")} className={inp} data-testid="input-order-fecha" />
              </Field>
              <Field label="Asignar trabajador (opcional)">
                <UserSelect users={users} value={form.asignado_a} onChange={set("asignado_a")} testid="select-order-asignado" />
              </Field>
            </div>
            <Textarea placeholder="Notas internas (opcional)" rows={2} value={form.notas} onChange={set("notas")} className={inp} data-testid="input-order-notas" style={form.tipo_trabajo === "fabricacion" ? {display:"none"} : {}} />
          </Group>

          <Group title={`Fotos ${photos.length ? `(${photos.length})` : ""}`}>
            <Photos photos={photos} setPhotos={setPhotos} />
          </Group>

          <Button onClick={create} disabled={saving} className="w-full h-12 text-base" data-testid="btn-create-order">
            {saving ? (photos.length ? "Guardando y subiendo fotos..." : "Guardando...") : "Crear pedido"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
