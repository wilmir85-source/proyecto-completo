import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "@/lib/api";
import { fileUrl } from "@/lib/stages";
import { ImagePlus, Loader2, X, Download, ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from "lucide-react";
import { toast } from "sonner";

export const uploadOrderPhotos = async (orderId, files) => {
  let ok = 0;
  for (const f of files) {
    const fd = new FormData();
    fd.append("file", f);
    try {
      await api.post(`/orders/${orderId}/photos`, fd);
      ok += 1;
    } catch (e) {
      toast.error(e.response?.data?.detail || `Error subiendo ${f.name}`);
    }
  }
  return ok;
};

export const OrderPhotos = ({ order, onChange, readOnly }) => {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const fotos = order.fotos || [];

  const upload = async (files) => {
    setUploading(true);
    await uploadOrderPhotos(order.id, files);
    setUploading(false);
    if (inputRef.current) inputRef.current.value = "";
    onChange();
  };

  const remove = async (path) => {
    try {
      await api.delete(`/orders/${order.id}/photos`, { params: { path } });
      toast.success("Foto eliminada");
      if (preview !== null && preview >= fotos.length - 1) setPreview(null);
      onChange();
    } catch (e) { toast.error(e.response?.data?.detail || "No se pudo eliminar la foto"); }
  };

  // ✅ DESCARGA ROBUSTA: usa la URL directa de Cloudinary con fl_attachment
  // (fuerza Content-Disposition: attachment → descarga como imagen, no como .html)
  const descargarFoto = (f) => {
    const directa = f.url || "";
    if (directa.includes("cloudinary.com")) {
      const urlAdj = directa.replace("/upload/", "/upload/fl_attachment/");
      const a = document.createElement("a");
      a.href = urlAdj;
      a.download = (f.nombre || "foto").replace(/\.[^.]+$/, "") + ".jpg";
      a.target = "_blank";
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success("Descargando foto...");
      return;
    }
    // Fallback: si no hay URL directa de Cloudinary, pedir al backend como blob
    const url = fileUrl(f.path, f.url);
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error("bad");
        return r.blob();
      })
      .then((blob) => {
        if (blob.type && blob.type.includes("html")) throw new Error("html");
        const u = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = u;
        a.download = f.nombre || "foto.jpg";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(u);
        toast.success("Foto descargada");
      })
      .catch(() => {
        toast.error("No se pudo descargar la imagen");
        window.open(url, "_blank");
      });
  };

  useEffect(() => {
    if (preview === null) return;
    setZoom(false);
    const onKey = (e) => {
      if (e.key === "Escape") setPreview(null);
      else if (e.key === "ArrowRight") setPreview((i) => Math.min(i + 1, fotos.length - 1));
      else if (e.key === "ArrowLeft") setPreview((i) => Math.max(i - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview, fotos.length]);

  const toggleZoom = (e) => {
    if (!zoom) {
      const r = e.currentTarget.getBoundingClientRect();
      setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
    }
    setZoom((z) => !z);
  };

  const goToPrev = () => {
    if (preview > 0) { setPreview(preview - 1); setZoom(false); }
  };

  const goToNext = () => {
    if (preview < fotos.length - 1) { setPreview(preview + 1); setZoom(false); }
  };

  const cur = preview !== null ? fotos[preview] : null;

  return (
    <div data-testid="order-photos">
      <div className="text-xs uppercase tracking-widest text-zinc-400 mb-3">Fotos de referencia ({fotos.length})</div>
      <div className="grid grid-cols-3 lg:grid-cols-2 gap-3">
        {fotos.map((f, i) => (
          <div key={f.path} className="relative group aspect-square rounded-lg overflow-hidden border border-white/10 bg-zinc-900">
            <img
              src={fileUrl(f.path, f.url)}
              alt={f.nombre}
              className="w-full h-full object-cover cursor-zoom-in"
              onClick={() => setPreview(i)}
              data-testid="order-photo-img"
            />
            {!readOnly && (
              <button
                onClick={() => remove(f.path)}
                className="absolute top-1 right-1 p-1 rounded-md bg-black/70 text-zinc-300 hover:text-red-400 md:opacity-0 group-hover:opacity-100 transition-opacity"
                data-testid="btn-delete-photo"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
        {!readOnly && (
          <button
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="aspect-square rounded-lg border border-dashed border-white/15 hover:border-[#c5a572]/50 hover:text-amber-400 text-zinc-400 flex flex-col items-center justify-center gap-1 text-xs transition-colors"
            data-testid="btn-add-photo"
          >
            {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ImagePlus className="w-5 h-5" />}
            {uploading ? "Subiendo..." : "Subir fotos"}
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => e.target.files?.length && upload([...e.target.files])}
        data-testid="input-photo-file"
      />

      {cur && createPortal(
        <div
          data-testid="photo-preview"
          className="fixed inset-0 z-[999] bg-black/95 backdrop-blur-sm flex flex-col items-center justify-center p-4"
          onClick={() => setPreview(null)}
        >
          <div className="flex-1 flex items-center justify-center w-full max-h-[80vh]">
            <div className="overflow-hidden rounded-xl border border-white/10 relative">
              <img
                src={fileUrl(cur.path, cur.url)}
                alt={cur.nombre}
                onClick={(e) => { e.stopPropagation(); toggleZoom(e); }}
                style={{ transformOrigin: origin, transform: zoom ? "scale(2)" : "scale(1)" }}
                className={`max-w-[92vw] max-h-[75vh] object-contain transition-transform duration-200 ${zoom ? "cursor-zoom-out" : "cursor-zoom-in"}`}
              />
            </div>
          </div>

          <div className="flex flex-col items-center gap-4 mt-4" onClick={(e) => e.stopPropagation()}>
            <div className="text-sm text-zinc-300 flex items-center gap-4">
              <span className="font-mono bg-zinc-800 px-3 py-1 rounded-full">{preview + 1} / {fotos.length}</span>
              <button
                onClick={toggleZoom}
                className="flex items-center gap-1 text-zinc-400 hover:text-white transition-colors"
              >
                {zoom ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
                {zoom ? "Alejar" : "Acercar"}
              </button>
            </div>

            <div className="flex gap-3 justify-center flex-wrap">
              {/* ✅ BOTÓN CORREGIDO: descarga la imagen real, no el HTML */}
              <button
                onClick={() => descargarFoto(cur)}
                className="flex items-center gap-2 px-5 py-2.5 bg-[#c5a572] hover:bg-[#b08d5b] text-black font-bold rounded-lg transition-colors text-sm"
              >
                <Download className="w-4 h-4" /> Descargar
              </button>
              <button
                onClick={() => setPreview(null)}
                className="flex items-center gap-2 px-5 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white font-medium rounded-lg transition-colors text-sm"
              >
                <X className="w-4 h-4" /> Cerrar
              </button>
            </div>
          </div>

          {fotos.length > 1 && (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); goToPrev(); }}
                disabled={preview === 0}
                className="fixed left-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-black/70 hover:bg-black/90 text-white disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                aria-label="Foto anterior"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); goToNext(); }}
                disabled={preview === fotos.length - 1}
                className="fixed right-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-black/70 hover:bg-black/90 text-white disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                aria-label="Foto siguiente"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}
        </div>,
        document.body
      )}
    </div>
  );
};
