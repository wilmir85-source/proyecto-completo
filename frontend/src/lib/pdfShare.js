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
