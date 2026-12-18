export const pdfFile = (doc, filename) => new File([doc.output("blob")], filename, { type: "application/pdf" });

// Descarga robusta para tablet/celular (iPad/Safari ignora a veces el atributo download).
export const savePdf = (doc, filename) => {
  const url = URL.createObjectURL(doc.output("blob"));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

export const waPhone = (tel) => {
  const d = (tel || "").replace(/\D/g, "");
  return d.length === 8 ? `502${d}` : d;
};

// Comparte el archivo con la hoja nativa (WhatsApp incluido); si no se puede, descarga y abre WhatsApp con el texto.
export const sharePdf = async (doc, filename, text, phone) => {
  const file = pdfFile(doc, filename);
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename, text }); return "shared"; }
    catch (e) { if (e?.name === "AbortError") return "cancelled"; }
  }
  savePdf(doc, filename);
  window.open(`https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(`${text}\n(Te adjunto el PDF)`)}`, "_blank");
  return "fallback";
};

// ─── Branding footer — se dibuja en TODAS las páginas de cualquier PDF ───────
// Llama esto al final de cada buildXxxPdf, ANTES de retornar el doc.
// @param doc  - instancia de jsPDF ya construida
// @param logo - base64 PNG del logo (string), puede ser null
// @param opts.isReceipt - si true agrega "Gracias por su preferencia" en cursiva dorada
export const drawPdfFooter = (doc, logo, { isReceipt = false } = {}) => {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const totalPages = doc.internal.pages.length - 1;
  const GOLD = [197, 165, 114]; // #c5a572

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    // Gold separator line (38mm from bottom)
    const lineY = H - 38;
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.5);
    doc.line(10, lineY, W - 10, lineY);

    let y = lineY + 7;

    // "Gracias por su preferencia" (solo recibos)
    if (isReceipt) {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(9);
      doc.setTextColor(...GOLD);
      doc.text("Gracias por su preferencia", W / 2, y, { align: "center" });
      y += 5;
    }

    // Logo (mandala) 12×12 mm, centrado
    if (logo) {
      const logoSz = 12;
      doc.addImage(logo, "PNG", W / 2 - logoSz / 2, y, logoSz, logoSz);
      y += logoSz + 3;
    } else {
      y += 3;
    }

    // "Desarrollado por Mundo de Joyas" — bold dorado
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...GOLD);
    doc.text("Desarrollado por Mundo de Joyas", W / 2, y, { align: "center" });
    y += 4.5;

    // "JARVIS · IA" — gris normal
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 100, 100);
    doc.text("JARVIS \u00B7 IA", W / 2, y, { align: "center" });
    y += 4;

    // "Documento generado por Mundo de Joyas" + "Guatemala" — gris claro
    doc.setFontSize(5.5);
    doc.setTextColor(150, 150, 150);
    doc.text("Documento generado por Mundo de Joyas", W / 2, y, { align: "center" });
    y += 3;
    doc.text("Guatemala", W / 2, y, { align: "center" });
  }
};
