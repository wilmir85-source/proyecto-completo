import { useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Plus, Trash2, Eye, FileText, Package, Globe } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const LOGO_PATH = "/logo.png"; // ✅ Tu logo real

export default function ProformaImportacion() {
  const [cliente, setCliente] = useState({ nombre: "", telefono: "", direccion: "" });
  const [items, setItems] = useState([]);
  const [saving, setSaving] = useState(false);

  const addItem = () => {
    setItems([...items, { nombre: "", descripcion: "", precio_q: 0, tipo: "stock", tiempo_entrega: "Inmediato" }]);
  };

  const updateItem = (index, field, value) => {
    const nuevos = [...items];
    nuevos[index][field] = value;
    setItems(nuevos);
  };

  const removeItem = (index) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const subtotalStock = items.filter(i => i.tipo === "stock").reduce((sum, i) => sum + (parseFloat(i.precio_q) || 0), 0);
  const subtotalImport = items.filter(i => i.tipo === "importacion").reduce((sum, i) => sum + (parseFloat(i.precio_q) || 0), 0);
  const total = subtotalStock + subtotalImport;
  const anticipo = total * 0.5;
  const saldo = total - anticipo;

  const loadLogo = () => new Promise((resolve) => {
    fetch(LOGO_PATH)
      .then((r) => r.blob())
      .then((blob) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      })
      .catch(() => resolve(null));
  });

  const generatePDF = async () => {
    if (!cliente.nombre) return toast.error("Ingresa el nombre del cliente");
    if (items.length === 0) return toast.error("Agrega al menos una máquina");

    const doc = new jsPDF();
    const logo = await loadLogo();

    // Encabezado con LOGO
    if (logo) {
      try { doc.addImage(logo, "PNG", 14, 12, 22, 22); } catch {}
    }
    doc.setFontSize(20);
    doc.setTextColor(197, 165, 114);
    doc.text("MUNDO DE JOYAS", logo ? 40 : 14, 22);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text("Proforma de Importación", logo ? 40 : 14, 28);

    // Datos del cliente
    doc.setFontSize(11);
    doc.setTextColor(0);
    doc.text(`Cliente: ${cliente.nombre}`, 14, 42);
    doc.text(`Teléfono: ${cliente.telefono || "-"}`, 14, 48);
    doc.text(`Dirección: ${cliente.direccion || "-"}`, 14, 54);

    // Tabla de máquinas
    const tableData = items.map((item, idx) => [
      idx + 1,
      item.nombre,
      item.descripcion,
      item.tipo === "stock" ? "Stock" : "Importación",
      item.tipo === "importacion" ? item.tiempo_entrega : "Inmediato",
      `Q${(parseFloat(item.precio_q) || 0).toLocaleString("es", {minimumFractionDigits: 2})}`
    ]);

    autoTable(doc, {
      startY: 62,
      head: [["#", "Máquina", "Descripción", "Tipo", "Entrega", "Precio"]],
      body: tableData,
      theme: "grid",
      headStyles: { fillColor: [197, 165, 114], textColor: [0, 0, 0] },
      styles: { fontSize: 9 }
    });

    // Totales
    const finalY = doc.lastAutoTable.finalY + 10;
    doc.setFontSize(11);
    doc.text(`Subtotal Stock: Q${subtotalStock.toLocaleString("es", {minimumFractionDigits: 2})}`, 14, finalY);
    doc.text(`Subtotal Importación: Q${subtotalImport.toLocaleString("es", {minimumFractionDigits: 2})}`, 14, finalY + 7);
    doc.setFontSize(13);
    doc.setTextColor(197, 165, 114);
    doc.text(`TOTAL: Q${total.toLocaleString("es", {minimumFractionDigits: 2})}`, 14, finalY + 16);
    doc.setFontSize(11);
    doc.setTextColor(0);
    doc.text(`Anticipo 50%: Q${anticipo.toLocaleString("es", {minimumFractionDigits: 2})}`, 14, finalY + 24);
    doc.text(`Saldo: Q${saldo.toLocaleString("es", {minimumFractionDigits: 2})}`, 14, finalY + 31);

    // Condiciones
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text("Condiciones de pago:", 14, finalY + 42);
    doc.text("• 50% de anticipo para iniciar el pedido", 14, finalY + 48);
    doc.text("• 50% contra entrega", 14, finalY + 54);
    doc.text("• Stock: entrega inmediata", 14, finalY + 60);
    doc.text("• Importación: según tiempo indicado en tabla", 14, finalY + 66);

    doc.save(`Proforma_${cliente.nombre.replace(/\s+/g, "_")}.pdf`);
    toast.success("PDF generado");
  };

  const saveProforma = async () => {
    if (!cliente.nombre) return toast.error("Ingresa el nombre del cliente");
    if (items.length === 0) return toast.error("Agrega al menos una máquina");
    setSaving(true);
    try {
      await api.post("/proformas", { cliente, items });
      toast.success("Proforma guardada");
      setCliente({ nombre: "", telefono: "", direccion: "" });
      setItems([]);
    } catch (e) {
      console.error("Error guardando proforma:", e);
      toast.error("Error al guardar");
    }
    setSaving(false);
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-4 md:p-8 pb-32 md:pb-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-2xl md:text-3xl font-bold mb-6" style={{ color: "var(--m-gold, #c5a572)" }}>
          💎 Proformas de Importación
        </h1>

        {/* Datos del cliente */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 mb-6">
          <h2 className="text-sm uppercase tracking-widest text-zinc-400 mb-3 font-bold">Datos del Cliente</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              placeholder="Nombre del cliente"
              value={cliente.nombre}
              onChange={(e) => setCliente({ ...cliente, nombre: e.target.value })}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:border-[#c5a572]/50 outline-none"
            />
            <input
              placeholder="Teléfono"
              value={cliente.telefono}
              onChange={(e) => setCliente({ ...cliente, telefono: e.target.value })}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:border-[#c5a572]/50 outline-none"
            />
            <input
              placeholder="Dirección"
              value={cliente.direccion}
              onChange={(e) => setCliente({ ...cliente, direccion: e.target.value })}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:border-[#c5a572]/50 outline-none"
            />
          </div>
        </div>

        {/* Máquinas */}
        <div className="space-y-4 mb-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm uppercase tracking-widest text-zinc-400 font-bold">Máquinas</h2>
            <button
              onClick={addItem}
              className="flex items-center gap-2 px-4 py-2 border-2 border-dashed border-[#c5a572]/50 rounded-xl text-[#c5a572] hover:bg-[#c5a572]/10 transition shrink-0"
            >
              <Plus className="w-4 h-4" /> Agregar máquina
            </button>
          </div>

          {items.map((item, idx) => (
            <div key={idx} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[#c5a572]">MÁQUINA {idx + 1}</span>
                <button onClick={() => removeItem(idx)} className="text-red-400 hover:text-red-300">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                <input
                  placeholder="Nombre de la máquina"
                  value={item.nombre}
                  onChange={(e) => updateItem(idx, "nombre", e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:border-[#c5a572]/50 outline-none"
                />
                <input
                  type="number"
                  placeholder="Precio (Q)"
                  value={item.precio_q || ""}
                  onChange={(e) => updateItem(idx, "precio_q", parseFloat(e.target.value) || 0)}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:border-[#c5a572]/50 outline-none"
                />
              </div>
              <input
                placeholder="Descripción breve"
                value={item.descripcion}
                onChange={(e) => updateItem(idx, "descripcion", e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:border-[#c5a572]/50 outline-none mb-3"
              />
              <div className="flex flex-col md:flex-row gap-3">
                <div className="flex-1 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => updateItem(idx, "tipo", "stock")}
                    className={`flex items-center justify-center gap-2 py-3 rounded-xl border-2 transition ${
                      item.tipo === "stock"
                        ? "bg-[#c5a572] text-black border-[#c5a572]"
                        : "border-zinc-700 text-zinc-400 hover:border-[#c5a572]/50"
                    }`}
                  >
                    <Package className="w-4 h-4" /> Stock
                  </button>
                  <button
                    onClick={() => updateItem(idx, "tipo", "importacion")}
                    className={`flex items-center justify-center gap-2 py-3 rounded-xl border-2 transition ${
                      item.tipo === "importacion"
                        ? "bg-[#c5a572] text-black border-[#c5a572]"
                        : "border-zinc-700 text-zinc-400 hover:border-[#c5a572]/50"
                    }`}
                  >
                    <Globe className="w-4 h-4" /> Importación
                  </button>
                </div>
                {item.tipo === "importacion" && (
                  <input
                    placeholder="Tiempo de entrega (ej: 12-20 días)"
                    value={item.tiempo_entrega}
                    onChange={(e) => updateItem(idx, "tiempo_entrega", e.target.value)}
                    className="flex-1 bg-zinc-950 border border-[#c5a572]/30 rounded-xl px-4 py-3 text-sm focus:border-[#c5a572]/50 outline-none"
                  />
                )}
              </div>
            </div>
          ))}

          {items.length === 0 && (
            <div className="text-center py-12 text-zinc-500 border-2 border-dashed border-zinc-800 rounded-2xl">
              No hay máquinas agregadas. Toca "Agregar máquina" para comenzar.
            </div>
          )}
        </div>

        {/* Totales */}
        <div className="bg-zinc-900 border border-[#c5a572]/30 rounded-2xl p-5 mb-6">
          <div className="space-y-2">
            <div className="flex justify-between text-sm text-zinc-400">
              <span>Subtotal Stock</span>
              <span>Q{subtotalStock.toLocaleString("es", { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="flex justify-between text-sm text-zinc-400">
              <span>Subtotal Importación</span>
              <span>Q{subtotalImport.toLocaleString("es", { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="border-t border-zinc-800 my-2"></div>
            <div className="flex justify-between text-lg font-bold" style={{ color: "var(--m-gold, #c5a572)" }}>
              <span>TOTAL</span>
              <span>Q{total.toLocaleString("es", { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="flex justify-between text-sm text-zinc-300">
              <span>Anticipo 50%</span>
              <span>Q{anticipo.toLocaleString("es", { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="flex justify-between text-sm text-zinc-300">
              <span>Saldo a pagar</span>
              <span>Q{saldo.toLocaleString("es", { minimumFractionDigits: 2 })}</span>
            </div>
          </div>
        </div>

        {/* Botones */}
        <div className="flex flex-col md:flex-row gap-3">
          <button
            onClick={generatePDF}
            className="flex-1 flex items-center justify-center gap-2 py-4 rounded-xl border-2 border-[#c5a572]/50 text-[#c5a572] hover:bg-[#c5a572]/10 transition font-medium"
          >
            <Eye className="w-5 h-5" /> Previsualizar / Generar PDF
          </button>
          <button
            onClick={saveProforma}
            disabled={saving}
            className="flex-1 flex items-center justify-center gap-2 py-4 rounded-xl bg-[#c5a572] text-black hover:bg-[#d4b87a] transition font-medium"
          >
            <FileText className="w-5 h-5" /> {saving ? "Guardando..." : "Guardar Proforma"}
          </button>
        </div>
      </div>
    </div>
  );
}
