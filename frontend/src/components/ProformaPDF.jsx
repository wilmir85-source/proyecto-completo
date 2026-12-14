import { useState } from "react";
import { toast } from "sonner";
import { Download, Send, Loader2 } from "lucide-react";
import { buildProformaPdf } from "@/lib/proformaPdf";
import { savePdf, sharePdf } from "@/lib/pdfShare";

const btn = "min-h-[56px] rounded-2xl font-semibold flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.99] transition-transform";

// Botones de descarga y WhatsApp. `ensureSaved` guarda la proforma (si hace falta) y devuelve el documento guardado.
export const ProformaPDF = ({ ensureSaved, className = "" }) => {
  const [busy, setBusy] = useState("");
  const run = async (kind) => {
    setBusy(kind);
    try {
      const p = await ensureSaved();
      if (!p) return;
      const doc = await buildProformaPdf({ numero: p.numero_proforma, fecha: p.fecha_creacion, vigencia: p.fecha_vigencia, cliente: p.cliente, items: p.items });
      const name = `${p.numero_proforma}.pdf`;
      if (kind === "dl") { savePdf(doc, name); toast.success(`${p.numero_proforma} descargada`); }
      else await sharePdf(doc, name, `Hola ${p.cliente.nombre}, te compartimos la proforma ${p.numero_proforma} de Mundo de Joyas.`, p.cliente.telefono);
    } catch (e) { toast.error(e.response?.data?.detail?.[0]?.msg || e.response?.data?.detail || "No se pudo generar el PDF"); }
    finally { setBusy(""); }
  };
  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${className}`}>
      <button type="button" onClick={() => run("dl")} disabled={!!busy} className={`${btn} btn-gold`} data-testid="btn-download-proforma-pdf">
        {busy === "dl" ? <Loader2 className="w-5 h-5 animate-spin" /> : <Download className="w-5 h-5" />} Descargar PDF</button>
      <button type="button" onClick={() => run("wa")} disabled={!!busy} className={`${btn} bg-[#1f9d55] text-white`} data-testid="btn-share-proforma-whatsapp">
        {busy === "wa" ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />} Enviar por WhatsApp</button>
    </div>
  );
};
