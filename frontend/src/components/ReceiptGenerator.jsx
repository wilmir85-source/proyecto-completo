import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Receipt, Loader2, Download, PackageCheck, Ban } from "lucide-react";
import { SignaturePad } from "@/components/SignaturePad";
import { buildReceiptPdf, RECEIPT_LABEL } from "@/lib/receiptPdf";
import { savePdf } from "@/lib/pdfShare";

export const downloadReceipt = async (id) => {
  const { data } = await api.get(`/receipts/${id}`);
  savePdf(await buildReceiptPdf(data), `${data.folio}_${data.folio_pedido}.pdf`);
};

const TypeBtn = ({ active, enabled, onClick, icon: I, label, hint, testid }) => (
  <button type="button" disabled={!enabled} onClick={onClick} data-testid={testid}
    className={`min-h-[72px] rounded-2xl border p-3 text-left flex items-center gap-3 transition-colors disabled:opacity-35 ${active ? "border-[#c5a572] bg-[#c5a572]/15" : "border-white/10 hover:border-[#c5a572]/50"}`}>
    <I className="w-6 h-6 text-[#c5a572] shrink-0" /><span><span className="block font-semibold text-zinc-100">{label}</span><span className="block text-xs text-zinc-400">{hint}</span></span>
  </button>
);

export const ReceiptGenerator = ({ order }) => {
  const delivered = order.stage === "Entregado";
  const cancelled = !!order.is_archived && !delivered;
  const [open, setOpen] = useState(false);
  const [tipo, setTipo] = useState(delivered ? "entrega" : "cancelacion");
  const [firma, setFirma] = useState("");
  const [firmante, setFirmante] = useState(order.cliente || "");
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState([]);
  useEffect(() => { if (open) api.get("/receipts", { params: { order_id: order.id } }).then((r) => setIssued(r.data)).catch(() => {}); }, [open, order.id]);
  const generate = async () => {
    const prev = issued.find((r) => r.tipo === tipo);
    if (prev && !window.confirm(`Este pedido ya tiene el recibo ${prev.folio}. ¿Emitir uno nuevo con otro número?`)) return;
    setBusy(true);
    try {
      const { data } = await api.post("/receipts", { order_id: order.id, tipo, firma, firmante });
      savePdf(await buildReceiptPdf(data), `${data.folio}_${data.folio_pedido}.pdf`);
      toast.success(`${RECEIPT_LABEL[tipo]} ${data.folio} generado`);
      setOpen(false); setFirma("");
    } catch (e) { toast.error(e.response?.data?.detail || "No se pudo generar el recibo"); }
    setBusy(false);
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="w-full min-h-[48px] rounded-xl border border-[#c5a572]/50 text-[#e8cf9c] font-semibold flex items-center justify-center gap-2 hover:bg-[#c5a572]/10" data-testid="btn-generate-receipt">
        <Receipt className="w-5 h-5" /> 🧾 Generar Recibo</button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="z-[120] w-[calc(100vw-1.5rem)] max-w-lg max-h-[90dvh] overflow-y-auto bg-zinc-950 border-[#c5a572]/40 rounded-2xl p-5" data-testid="receipt-dialog">
          <DialogHeader className="text-left"><DialogTitle className="font-display text-2xl text-gold-gradient">Generar recibo</DialogTitle>
            <DialogDescription className="text-zinc-400">Pedido {order.folio || "S/N"} · {order.cliente}</DialogDescription></DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <TypeBtn active={tipo === "entrega"} enabled={delivered} onClick={() => setTipo("entrega")} icon={PackageCheck} label="Recibo de Entrega" hint="El pedido se entregó" testid="btn-receipt-type-entrega" />
            <TypeBtn active={tipo === "cancelacion"} enabled={cancelled} onClick={() => setTipo("cancelacion")} icon={Ban} label="Recibo de Cancelación" hint="El pedido se canceló" testid="btn-receipt-type-cancelacion" />
          </div>
          <label className="block space-y-1.5"><span className="text-xs text-zinc-400">Nombre de quien firma</span>
            <input value={firmante} onChange={(e) => setFirmante(e.target.value)} className="w-full min-h-[48px] rounded-xl bg-zinc-900 border border-zinc-800 px-3 text-base text-zinc-100" data-testid="input-receipt-signer" /></label>
          <div><div className="text-xs text-zinc-400 mb-1.5">Firma digital (opcional)</div><SignaturePad onChange={setFirma} /></div>
          <button type="button" onClick={generate} disabled={busy} className="btn-gold w-full min-h-[56px] rounded-2xl font-semibold flex items-center justify-center gap-2 disabled:opacity-60" data-testid="btn-receipt-submit">
            {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Download className="w-5 h-5" />} Generar y descargar PDF</button>
          {issued.length > 0 && (
            <div className="border-t border-white/10 pt-3 space-y-2" data-testid="receipt-issued-list">
              <div className="text-xs uppercase tracking-widest text-zinc-400">Recibos ya emitidos</div>
              {issued.map((r) => (
                <button key={r.id} type="button" onClick={() => downloadReceipt(r.id).catch(() => toast.error("No se pudo descargar"))} data-testid={`btn-reissue-${r.id}`}
                  className="w-full min-h-[44px] rounded-xl bg-white/5 px-3 flex items-center justify-between text-sm text-zinc-200 hover:bg-white/10">
                  <span><b className="font-mono text-[#c5a572]">{r.folio}</b> · {RECEIPT_LABEL[r.tipo]}</span><Download className="w-4 h-4" />
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
