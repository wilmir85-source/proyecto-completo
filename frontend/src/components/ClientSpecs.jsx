import { parseNotes, CLIENT_SPEC_FIELDS } from "@/lib/orderNotes";

// Fixed light colours on purpose: must stay readable in both day and night themes.
export const ClientSpecs = ({ order, suppressFreeNotes = false }) => {
  const { fields, free } = parseNotes(order.notas);
  const rows = [...CLIENT_SPEC_FIELDS.filter(([k]) => order[k] !== undefined && order[k] !== null && order[k] !== "").map(([k, l]) => [l, String(order[k])]), ...fields];
  return (
    <section className="rounded-xl bg-[#FFF9E6] border-l-[5px] border-[#C0392B] p-5 text-black shadow-md" data-testid="client-specs">
      <h3 className="text-[18px] font-bold text-[#922B21] tracking-wide flex items-center gap-2">📋 ESPECIFICACIONES DEL CLIENTE</h3>
      {order.descripcion && <p className="mt-3 text-[17px] font-semibold leading-[1.6] break-words" data-testid="client-specs-description">{order.descripcion}</p>}
      {rows.length > 0 && (
        <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5" data-testid="client-specs-fields">
          {rows.map(([l, v], i) => (
            <div key={`${l}-${i}`} className="text-[16px] leading-[1.6] break-words"><dt className="inline font-bold">{l}: </dt><dd className="inline">{v}</dd></div>
          ))}
        </dl>
      )}
      {free && !suppressFreeNotes && (
        <div className="mt-4 rounded-lg bg-white border-2 border-[#C0392B]/40 p-3" data-testid="client-specs-notes">
          <div className="text-xs font-bold uppercase tracking-widest text-[#922B21] mb-1">Notas</div>
          <p className="text-[16px] leading-[1.6] whitespace-pre-line break-words">{free}</p>
        </div>
      )}
      {order.ruta?.length > 0 && (
        <p className="mt-4 pt-3 border-t border-[#C0392B]/20 text-[15px] leading-[1.6] break-words" data-testid="client-specs-route"><b>RUTA:</b> {order.ruta.join(" > ")}</p>
      )}
      {!order.descripcion && !rows.length && !free && <p className="mt-3 text-[16px] italic">Sin especificaciones registradas.</p>}
    </section>
  );
};
