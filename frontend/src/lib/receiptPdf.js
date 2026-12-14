import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
export const money = (n) => `Q ${Number(n || 0).toLocaleString("es-GT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const logoPng = () => fetch("/logo.png").then((r) => (r.ok ? r.blob() : null)).then((b) => b && new Promise((res) => {
  const fr = new FileReader(); fr.onloadend = () => res(fr.result); fr.onerror = () => res(null); fr.readAsDataURL(b);
})).catch(() => null);

const GOLD = [176, 128, 51];
const d = (iso) => new Date(iso).toLocaleDateString("es-GT", { day: "2-digit", month: "long", year: "numeric" });

export const RECEIPT_LABEL = { entrega: "Recibo de Entrega", cancelacion: "Recibo de Cancelación" };

export const buildReceiptPdf = async (r) => {
  const doc = new jsPDF({ unit: "mm", format: "letter" });
  const W = doc.internal.pageSize.getWidth();
  const logo = await logoPng();
  if (logo) { try { doc.addImage(logo, "PNG", 15, 12, 22, 22); } catch { /* logo opcional */ } }
  doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.setTextColor(30, 26, 20);
  doc.text("MUNDO DE JOYAS", 41, 21);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(110);
  doc.text(RECEIPT_LABEL[r.tipo], 41, 27);
  doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(...GOLD);
  doc.text(r.folio, W - 15, 20, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(110);
  doc.text(`Emitido: ${d(r.fecha_emision)}`, W - 15, 26, { align: "right" });
  doc.setDrawColor(...GOLD); doc.setLineWidth(0.6); doc.line(15, 38, W - 15, 38);

  autoTable(doc, {
    startY: 46, theme: "plain",
    body: [["Folio del recibo", r.folio], ["Folio del pedido", r.folio_pedido], ["Cliente", r.cliente], r.telefono && ["Teléfono", r.telefono],
      ["Descripción de la pieza", r.descripcion || "—"], [r.tipo === "entrega" ? "Fecha de entrega" : "Fecha de cancelación", d(r.fecha_evento)]].filter(Boolean),
    styles: { fontSize: 11, cellPadding: 2.5, textColor: [30, 26, 20] }, columnStyles: { 0: { fontStyle: "bold", cellWidth: 55, textColor: [110, 100, 90] } },
  });
  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 6, theme: "grid",
    head: [["Monto total", "Anticipo / abonos pagados", "Saldo"]],
    body: [[money(r.total), money(r.abonado), money(r.saldo)]],
    styles: { fontSize: 12, halign: "center", cellPadding: 4, lineColor: [225, 215, 195], textColor: [30, 26, 20] },
    headStyles: { fillColor: [30, 26, 20], textColor: [240, 211, 145], fontSize: 10 },
  });
  let y = doc.lastAutoTable.finalY + 12;
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(60);
  const msg = r.tipo === "entrega" ? "El cliente declara haber recibido la pieza descrita a su entera satisfacción."
    : "Se deja constancia de la cancelación del pedido descrito.";
  doc.text(doc.splitTextToSize(msg, W - 30), 15, y);
  y += 22;
  if (r.firma) doc.addImage(r.firma, "PNG", W / 2 - 35, y - 18, 70, 26);
  doc.setDrawColor(120); doc.setLineWidth(0.3); doc.line(W / 2 - 40, y + 10, W / 2 + 40, y + 10);
  doc.setFontSize(9); doc.setTextColor(110);
  doc.text(r.firmante ? `Firma: ${r.firmante}` : "Firma del cliente", W / 2, y + 15, { align: "center" });
  doc.text(`Recibo N.º ${r.folio} · Emitido por ${r.emitido_por}`, W / 2, doc.internal.pageSize.getHeight() - 12, { align: "center" });
  return doc;
};
