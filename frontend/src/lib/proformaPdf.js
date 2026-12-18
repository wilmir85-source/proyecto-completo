import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { drawPdfFooter } from "@/lib/pdfShare";

export const money = (n) => `Q ${Number(n || 0).toLocaleString("es-GT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const totals = (items) => {
  const total = Math.round(items.reduce((s, i) => s + (parseFloat(i.precio_q) || 0), 0) * 100) / 100;
  const anticipo = Math.round((total / 2) * 100) / 100;
  return { subtotal: total, total, anticipo, saldo: Math.round((total - anticipo) * 100) / 100 };
};
export const conditionsText = (items) => {
  const imp = [...new Set(items.filter((i) => i.tipo === "importacion").map((i) => i.tiempo_entrega?.trim()).filter(Boolean))];
  const tiempos = [items.some((i) => i.tipo === "stock") && "Inmediato para Stock", items.some((i) => i.tipo === "importacion") && `${imp.join(" / ") || "por confirmar"} para Importación`].filter(Boolean).join(". ");
  return ["Condiciones de pago: 50% de anticipo para iniciar, 50% contra entrega.", `Tiempos: ${tiempos}.`];
};
export const deliveryOf = (i) => (i.tipo === "importacion" ? `Importación · ${i.tiempo_entrega || "por confirmar"}` : "Disponible (Stock)");

export const logoPng = () => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas");
    c.width = 240; c.height = 240;
    c.getContext("2d").drawImage(img, 0, 0, 240, 240);
    resolve(c.toDataURL("image/png"));
  };
  img.onerror = () => resolve(null);
  img.src = "/logo.svg";
});

const GOLD = [176, 128, 51];

export const buildProformaPdf = async ({ numero, fecha, vigencia, cliente, items }) => {
  const doc = new jsPDF({ unit: "mm", format: "letter" });
  const W = doc.internal.pageSize.getWidth();
  const logo = await logoPng();
  if (logo) doc.addImage(logo, "PNG", 15, 12, 22, 22);
  doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.setTextColor(30, 26, 20);
  doc.text("MUNDO DE JOYAS", 41, 21);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(110);
  doc.text("Proforma de maquinaria", 41, 27);
  doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...GOLD);
  doc.text(numero, W - 15, 20, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(110);
  doc.text(`Fecha: ${new Date(fecha).toLocaleDateString("es-GT")}`, W - 15, 26, { align: "right" });
  if (vigencia) doc.text(`Válida hasta: ${new Date(vigencia).toLocaleDateString("es-GT")}`, W - 15, 31, { align: "right" });
  doc.setDrawColor(...GOLD); doc.setLineWidth(0.6); doc.line(15, 38, W - 15, 38);

  doc.setFontSize(10); doc.setTextColor(30, 26, 20);
  doc.setFont("helvetica", "bold"); doc.text("Cliente", 15, 46);
  doc.setFont("helvetica", "normal");
  [cliente.nombre, cliente.telefono && `Tel: ${cliente.telefono}`, cliente.direccion && `Dirección: ${cliente.direccion}`].filter(Boolean)
    .forEach((t, k) => doc.text(doc.splitTextToSize(t, W - 30), 15, 52 + k * 5.5));

  const t = totals(items);
  autoTable(doc, {
    startY: 70,
    head: [["#", "Máquina", "Descripción", "Entrega", "Precio"]],
    body: items.map((i, k) => [k + 1, i.nombre, i.descripcion || "", deliveryOf(i), money(i.precio_q)]),
    foot: [
      [{ content: "TOTAL GENERAL", colSpan: 4, styles: { halign: "right" } }, money(t.total)],
      [{ content: "ANTICIPO 50%", colSpan: 4, styles: { halign: "right" } }, money(t.anticipo)],
      [{ content: "SALDO A PAGAR", colSpan: 4, styles: { halign: "right" } }, money(t.saldo)],
    ],
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2.5, lineColor: [225, 215, 195], textColor: [30, 26, 20] },
    headStyles: { fillColor: [30, 26, 20], textColor: [240, 211, 145] },
    footStyles: { fillColor: [250, 244, 232], textColor: [30, 26, 20], fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 9 }, 1: { cellWidth: 42 }, 3: { cellWidth: 38 }, 4: { cellWidth: 30, halign: "right" } },
  });
  let y = doc.lastAutoTable.finalY + 10;
  if (y > doc.internal.pageSize.getHeight() - 30) { doc.addPage(); y = 20; }
  doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.text("Condiciones", 15, y);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  conditionsText(items).forEach((line) => { const l = doc.splitTextToSize(line, W - 30); y += 5.5; doc.text(l, 15, y); y += (l.length - 1) * 4.5; });

  // Branding footer en todas las páginas (proforma = no es recibo)
  drawPdfFooter(doc, logo, { isReceipt: false });
  return doc;
};
