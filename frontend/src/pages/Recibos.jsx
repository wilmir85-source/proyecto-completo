import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Search, Download, Loader2, Receipt } from "lucide-react";
import { RECEIPT_LABEL } from "@/lib/receiptPdf";
import { downloadReceipt } from "@/components/ReceiptGenerator";
import { money } from "@/lib/proformaPdf";

export default function Recibos() {
  const [list, setList] = useState(null);
  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => { api.get("/receipts").then((r) => setList(r.data)).catch(() => toast.error("No se pudieron cargar los recibos")); }, []);
  const shown = useMemo(() => (list || []).filter((r) => (!tipo || r.tipo === tipo) && `${r.folio} ${r.folio_pedido} ${r.cliente}`.toLowerCase().includes(q.toLowerCase())), [list, q, tipo]);
  const dl = async (r) => { setBusy(r.id); try { await downloadReceipt(r.id); } catch { toast.error("No se pudo descargar"); } setBusy(""); };
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 pb-40 lg:pb-10 text-[var(--m-text)]" data-testid="recibos-page">
      <h1 className="font-display text-4xl sm:text-5xl">Recibos emitidos</h1>
      <p className="text-[var(--m-muted)] mt-2">Recibos de entrega y cancelación generados desde los pedidos.</p>
      <div className="mt-6 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--m-gold)]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar recibo, pedido o cliente" className="w-full min-h-[48px] rounded-xl border border-[var(--m-border)] bg-[var(--m-surface)] pl-9 pr-3 text-base" data-testid="input-search-receipts" /></div>
        <select value={tipo} onChange={(e) => setTipo(e.target.value)} className="min-h-[48px] rounded-xl border border-[var(--m-border)] bg-[var(--m-surface)] px-3 text-base" data-testid="select-receipt-type">
          <option value="">Todos</option><option value="entrega">Entregas</option><option value="cancelacion">Cancelaciones</option></select>
      </div>
      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-3">
        {!list ? <div className="md:col-span-2 py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#c5a572]" /></div>
          : shown.length ? shown.map((r) => (
            <div key={r.id} className="rounded-2xl border border-[var(--m-border)] bg-[var(--m-surface)] p-4 flex items-center gap-3" data-testid={`receipt-${r.id}`}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><span className="font-mono font-bold text-[var(--m-gold)]">{r.folio}</span>
                  <span className={`text-xs rounded-full px-2 py-0.5 ${r.tipo === "entrega" ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : "bg-red-500/10 text-[var(--m-danger)]"}`}>{RECEIPT_LABEL[r.tipo]}</span></div>
                <div className="text-base truncate mt-0.5">{r.cliente} · <span className="font-mono text-sm">{r.folio_pedido}</span></div>
                <div className="text-xs text-[var(--m-muted)]">{new Date(r.fecha_emision).toLocaleDateString("es-GT")} · Total {money(r.total)} · por {r.emitido_por}</div>
              </div>
              <button type="button" onClick={() => dl(r)} disabled={busy === r.id} aria-label="Descargar PDF" className="w-12 h-12 rounded-xl btn-gold flex items-center justify-center shrink-0" data-testid={`btn-download-receipt-${r.id}`}>
                {busy === r.id ? <Loader2 className="w-5 h-5 animate-spin" /> : <Download className="w-5 h-5" />}</button>
            </div>
          )) : <div className="md:col-span-2 py-20 text-center text-[var(--m-muted)]" data-testid="receipts-empty"><Receipt className="w-10 h-10 mx-auto mb-3 text-[#c5a572]/50" strokeWidth={1.2} />Aún no hay recibos.</div>}
      </div>
    </div>
  );
}
