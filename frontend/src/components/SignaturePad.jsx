import { useEffect, useRef, useState } from "react";

// Lienzo para firmar con el dedo o lápiz (tablet/celular) o con el mouse.
export const SignaturePad = ({ onChange }) => {
  const ref = useRef(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);
  useEffect(() => {
    const c = ref.current;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio; c.height = c.offsetHeight * ratio;
    const ctx = c.getContext("2d");
    ctx.scale(ratio, ratio); ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#111";
  }, []);
  const pos = (e) => { const r = ref.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = (e) => { e.preventDefault(); ref.current.setPointerCapture(e.pointerId); drawing.current = true; const ctx = ref.current.getContext("2d"); ctx.beginPath(); ctx.moveTo(...pos(e)); };
  const move = (e) => { if (!drawing.current) return; const ctx = ref.current.getContext("2d"); ctx.lineTo(...pos(e)); ctx.stroke(); };
  const up = () => { if (!drawing.current) return; drawing.current = false; setEmpty(false); onChange(ref.current.toDataURL("image/png")); };
  const clear = () => { const c = ref.current; c.getContext("2d").clearRect(0, 0, c.width, c.height); setEmpty(true); onChange(""); };
  return (
    <div className="space-y-2">
      <div className="relative rounded-xl border-2 border-dashed border-[#c5a572]/60 bg-white overflow-hidden">
        <canvas ref={ref} className="block w-full h-44 touch-none cursor-crosshair" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} data-testid="signature-canvas" />
        {empty && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-stone-400 text-sm">Firme aquí con el dedo</span>}
        <div className="pointer-events-none absolute left-6 right-6 bottom-8 border-b border-stone-300" />
      </div>
      <button type="button" onClick={clear} className="min-h-[44px] px-4 rounded-xl text-sm text-[var(--m-muted)] hover:bg-[var(--m-surface-2)]" data-testid="btn-signature-clear">Borrar firma</button>
    </div>
  );
};
