import { useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Plus, Trash2, Eye, FileText, Package, Globe, Percent, DollarSign } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const LOGO_PATH = "/logo.png";

export default function ProformaImportacion() {
  const [cliente, setCliente] = useState({ nombre: "", telefono: "", direccion: "" });
  const [items, setItems] = useState([]);
  const [saving, setSaving] = useState(false);
  
  const [descuentoTipo, setDescuentoTipo] = useState("porcentaje");
  const [descuentoValor, setDescuentoValor] = useState(0);
  const [abonoPagado, setAbonoPagado] = useState(0);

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
  const subtotal = subtotalStock + subtotalImport;
  
  const descuentoMonto = descuentoTipo === "porcentaje" 
    ? (subtotal * (descuentoValor || 0)) / 100 
    : (descuentoValor || 0);
  
  const total = Math.max(subtotal - descuentoMonto, 0);
  const anticipo50 = total * 0.5;
  const saldo = Math.max(total - abonoPagado, 0);
  const pagadoTotalidad = abonoPagado >= total && total > 0;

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

    if (logo) {
      try { doc.addImage(logo, "PNG", 14, 12, 22, 22); } catch {}
    }
    doc.setFontSize(20);
    doc.setTextColor(197, 165, 114);
    doc.text("MUNDO DE JOYAS", logo ? 40 : 14, 22);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text("Proforma de Importación", logo ? 40 : 14, 28);

    doc.setFontSize(11);
    doc.setTextColor(0);
    doc.text(`Cliente: ${cliente.nombre}`, 14, 42);
    doc.text(`Teléfono: ${cliente.telefono || "-"}`, 14, 48);
    doc.text(`Dirección: ${cliente.direccion || "-"}`, 14, 54);

    const tableData = items.map((item, idx) => [
      idx + 1,
      item.nombre,
      item.descripcion,
      item.tipo === "stock" ? "Stock" : "Importación",
      item.tipo === "importacion" ? item.tiempo_entrega : "Inmediato",
      `Q${(parseFloat(item.precio_q) || 0).toLocaleString("es", {minimumFractionDigits: 2})}`
    ]);

    // ✅ TABLA CON COLUMNAS AJUSTADAS para que la descripción no se salga
    autoTable(doc, {
      startY: 62,
      head: [["#", "Máquina", "Descripción", "Tipo", "Entrega", "Precio"]],
      body: tableData,
      theme: "grid",
      headStyles: { fillColor: [197, 165, 114], textColor: [0, 0, 0], fontSize: 9 },
      styles: { fontSize: 8, cellPadding: 2 },
      columnStyles: {
        0: { cellWidth: 10 },
        1: { cellWidth: 25 },
        2: { cellWidth: 70 }, // ✅ Descripción más ancha
        3: { cellWidth: 25 },
        4: { cellWidth: 25 },
        5: { cellWidth: 30 }
      }
    });

    const finalY = doc.lastAutoTable.finalY + 10;
    doc.setFontSize(11);
    doc.text(`Subtotal Stock: Q${subtotalStock.toLocaleString("es", {minimumFractionDigits: 2})}`, 14, finalY);
    doc.text(`Subtotal Importación: Q${subtotalImport.toLocaleString("es", {minimumFractionDigits: 2})}`, 14, finalY + 7);
    
    if (descuentoMonto > 0) {
      doc.setTextColor(220, 38, 38);
      doc.text(`Descuento: -Q${descuentoMonto.toLocaleString("es", {minimumFractionDigits: 2})}`, 14, finalY + 14);
      doc.setTextColor(0);
    }
    
    doc.setFontSize(13);
    doc.setTextColor(197, 165, 114);
    doc.text(`TOTAL: Q${total.toLocaleString("es", {minimumFractionDigits: 2})}`, 14, finalY + (descuentoMonto > 0 ? 24 : 16));
    doc.setFontSize(11);
    doc.setTextColor(0);
    
    const yPos = finalY + (descuentoMonto > 0 ? 32 : 24);
    
    // ✅ MOSTRAR REFERENCIA DE 50% (solo informativo)
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Anticipo sugerido (50%): Q${anticipo50.toLocaleString("es", {minimumFractionDigits: 2})}`, 14, yPos);
    
    // ✅ MOSTRAR ABONO REAL PAGADO
    doc.setFontSize(11);
    doc.setTextColor(5, 150, 105);
    doc.text(`Abono pagado: Q${abonoPagado.toLocaleString("es", {minimumFractionDigits: 2})}`, 14, yPos + 8);
    
    // ✅ MOSTRAR SALDO RESTANTE
    doc.setTextColor(saldo === 0 ? 5 : 217, saldo === 0 ? 150 : 119, saldo === 0 ? 105 : 6);
    doc.text(`Saldo restante: Q${saldo.toLocaleString("es", {minimumFractionDigits: 2})}`, 14, yPos + 16);
    
    if (pagadoTotalidad) {
      doc.setTextColor(5, 150, 105);
      doc.setFontSize(12);
      doc.text("✓ PAGADO EN SU TOTALIDAD", 14, yPos + 26);
      doc.setTextColor(0);
      doc.setFontSize(11);
    }

    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text("Condiciones de pago:", 14, yPos + 36);
    doc.text("• 50% de anticipo para iniciar el pedido", 14, yPos + 42);
    doc.text("• 50% contra entrega", 14, yPos + 48);
    doc.text("• Stock: entrega inmediata", 14, yPos + 54);
    doc.text("• Importación: según tiempo indicado en tabla", 14, yPos + 60);

    doc.save(`Proforma_${cliente.nombre.replace(/\s+/g, "_")}.pdf`);
    toast.success("PDF generado");
  };

  const saveProforma = async () => {
    if (!cliente.nombre) return toast.error("Ingresa el nombre del cliente");
    if (items.length === 0) return toast.error("Agrega al menos una máquina");
    setSaving(true);
    try {
      await api.post("/proformas", { 
        cliente, 
        items,
        descuento: { tipo: descuentoTipo, valor: descuentoValor, monto: descuentoMonto },
        abono_pagado: abonoPagado,
        total: total,
        saldo: saldo,
        pagado_totalidad: pagadoTotalidad
      });
      toast.success("Proforma guardada");
      setCliente({ nombre: "", telefono: "", direccion: "" });
      setItems([]);
      setDescuentoValor(0);
      setAbonoPagado(0);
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
                  type="text"
                  inputMode="decimal"
                  placeholder="Precio (Q)"
                  value={item.precio_q === 0 ? "" : item.precio_q}
                  onChange={(e) => {
                    const val = e.target.value.replace(/[^0-9.]/g, "");
                    updateItem(idx, "precio_q", val === "" ? 0 : parseFloat(val));
                  }}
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

        {subtotal > 0 && (
          <div className="bg-zinc-900 border border-red-900/30 rounded-2xl p-5 mb-6">
            <h2 className="text-sm uppercase tracking-widest text-red-400 mb-3 font-bold flex items-center gap-2">
              <Percent className="w-4 h-4" /> Descuento (opcional)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-1">
                <label className="text-xs text-zinc-400 mb-1 block">Tipo de descuento</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setDescuentoTipo("porcentaje")}
                    className={`py-2.5 rounded-lg border-2 transition text-sm ${
                      descuentoTipo === "porcentaje"
                        ? "bg-red-900/30 border-red-700 text-red-300"
                        : "border-zinc-700 text-zinc-400"
                    }`}
                  >
                    % Porcentaje
                  </button>
                  <button
                    onClick={() => setDescuentoTipo("monto")}
                    className={`py-2.5 rounded-lg border-2 transition text-sm ${
                      descuentoTipo === "monto"
                        ? "bg-red-900/30 border-red-700 text-red-300"
                        : "border-zinc-700 text-zinc-400"
                    }`}
                  >
                    $ Monto fijo
                  </button>
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="text-xs text-zinc-400 mb-1 block">
                  {descuentoTipo === "porcentaje" ? "Porcentaje (%)" : "Monto (Q)"}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder={descuentoTipo === "porcentaje" ? "Ej: 10" : "Ej: 500"}
                  value={descuentoValor === 0 ? "" : descuentoValor}
                  onChange={(e) => {
                    const val = e.target.value.replace(/[^0-9.]/g, "");
                    setDescuentoValor(val === "" ? 0 : parseFloat(val));
                  }}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:border-red-700/50 outline-none"
                />
              </div>
            </div>
            {descuentoMonto > 0 && (
              <div className="mt-3 text-sm text-red-400 font-bold">
                Descuento aplicado: -Q{descuentoMonto.toLocaleString("es", { minimumFractionDigits: 2 })}
              </div>
            )}
          </div>
        )}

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
            {descuentoMonto > 0 && (
              <div className="flex justify-between text-sm text-red-400 font-bold">
                <span>Descuento</span>
                <span>-Q{descuentoMonto.toLocaleString("es", { minimumFractionDigits: 2 })}</span>
              </div>
            )}
            <div className="border-t border-zinc-800 my-2"></div>
            <div className="flex justify-between text-lg font-bold" style={{ color: "var(--m-gold, #c5a572)" }}>
              <span>TOTAL</span>
              <span>Q{total.toLocaleString("es", { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="flex justify-between text-sm text-zinc-500 italic">
              <span>Anticipo sugerido (50%)</span>
              <span>Q{anticipo50.toLocaleString("es", { minimumFractionDigits: 2 })}</span>
            </div>
          </div>
        </div>

        {total > 0 && (
          <div className="bg-zinc-900 border border-emerald-900/30 rounded-2xl p-5 mb-6">
            <h2 className="text-sm uppercase tracking-widest text-emerald-400 mb-3 font-bold flex items-center gap-2">
              <DollarSign className="w-4 h-4" /> Pagos y Abonos
            </h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-zinc-400 mb-1 block">Abono pagado por el cliente (Q)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Ej: 18000"
                  value={abonoPagado === 0 ? "" : abonoPagado}
                  onChange={(e) => {
                    const val = e.target.value.replace(/[^0-9.]/g, "");
                    setAbonoPagado(val === "" ? 0 : parseFloat(val));
                  }}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:border-emerald-700/50 outline-none"
                />
                <p className="text-[10px] text-zinc-500 mt-1">
                  Ingresa el monto real que el cliente adelantó (puede ser diferente al 50%)
                </p>
              </div>
              
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-zinc-800">
                <div className="bg-zinc-950 rounded-lg p-3">
                  <div className="text-xs text-zinc-500 mb-1">Abono pagado</div>
                  <div className="text-lg font-bold text-emerald-400">
                    Q{abonoPagado.toLocaleString("es", { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <div className="bg-zinc-950 rounded-lg p-3">
                  <div className="text-xs text-zinc-500 mb-1">Saldo restante</div>
                  <div className={`text-lg font-bold ${saldo === 0 ? "text-emerald-400" : "text-amber-400"}`}>
                    Q{saldo.toLocaleString("es", { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              {pagadoTotalidad && (
                <div className="bg-emerald-900/20 border border-emerald-700/50 rounded-lg p-3 text-center">
                  <div className="text-emerald-400 font-bold text-sm">✓ PAGADO EN SU TOTALIDAD</div>
                </div>
              )}
            </div>
          </div>
        )}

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
