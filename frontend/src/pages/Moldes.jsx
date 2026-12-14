import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Loader2, Camera, Images, Menu, Plus, Search, X, FileText, Gem, Share2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { MoldeSidebar } from "@/components/MoldeSidebar";
import { MoldeCard } from "@/components/MoldeCard";
import { MoldeDetail } from "@/components/MoldeDetail";
import { NewMoldeDialog } from "@/components/NewMoldeDialog";
import { ScanCollectionDialog } from "@/components/ScanCollectionDialog";
import { applyFilters, sortMolds, categoryOf, SORTS, CATEGORY_PLURAL, catalogUrl, shareLink } from "@/lib/molds";

const EMPTY_F = { search: "", cat: "", sub: "", lib: "", metal: "", estado: "", quick: "", fav: false, from: "", to: "" };

export default function Moldes() {
  const { user } = useAuth();
  const canPublish = ["admin", "ventas"].includes(user?.role);
  const [libraries, setLibraries] = useState([]);
  const [molds, setMolds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [f, setF] = useState(EMPTY_F);
  const [sort, setSort] = useState("recent");
  const [drawer, setDrawer] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [newOpen, setNewOpen] = useState(false);
  const [scanAsk, setScanAsk] = useState(false);
  const [scanTarget, setScanTarget] = useState({ libId: null, newName: "" });

  const [batchOpen, setBatchOpen] = useState(false);
  const [batchTitle, setBatchTitle] = useState("");
  const [batchMoldes, setBatchMoldes] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSheet, setCurrentSheet] = useState(0);
  const [totalSheets, setTotalSheets] = useState(0);
  const singleFileRef = useRef(null);
  const multipleFileRef = useRef(null);

  const loadLibraries = useCallback(async () => {
    try { const r = await api.get("/libraries"); setLibraries(r.data); } catch { toast.error("Error al cargar colecciones"); }
  }, []);
  const loadMolds = useCallback(async () => {
    try { const r = await api.get("/molds"); setMolds(r.data); } catch { toast.error("Error al cargar moldes"); }
    setLoading(false);
  }, []);
  useEffect(() => { loadLibraries(); loadMolds(); }, [loadLibraries, loadMolds]);

  const currentLib = libraries.find((l) => l.id === f.lib);
  const visible = useMemo(() => sortMolds(applyFilters(molds, f), sort), [molds, f, sort]);
  const counts = useMemo(() => {
    const c = { all: molds.length, cat: {}, lib: {}, public: molds.filter((m) => m.mostrar_en_catalogo).length };
    molds.forEach((m) => { const k = categoryOf(m); c.cat[k] = (c.cat[k] || 0) + 1; if (m.libreria_id) c.lib[m.libreria_id] = (c.lib[m.libreria_id] || 0) + 1; });
    return c;
  }, [molds]);

  const createLibrary = async (nombre) => {
    if (!nombre.trim()) { toast.error("Escribe un nombre"); return false; }
    try { const { data } = await api.post("/libraries", { nombre: nombre.trim() }); await loadLibraries(); toast.success("Colección creada"); return data; }
    catch { toast.error("Error al crear"); return false; }
  };
  const deleteLibrary = async (lib) => {
    if (!window.confirm(`¿Borrar la colección "${lib.nombre}"? Sus moldes NO se borran, quedan en "Sin colección".`)) return;
    try { await api.delete(`/libraries/${lib.id}`); if (f.lib === lib.id) setF((p) => ({ ...p, lib: "" })); await Promise.all([loadLibraries(), loadMolds()]); toast.success("Colección eliminada"); }
    catch { toast.error("Error al borrar"); }
  };

  const shareCatalog = (lib) => shareLink(catalogUrl(lib?.id), lib ? `Colección ${lib.nombre} · Mundo de Joyas` : "Catálogo · Mundo de Joyas", toast);
  const pickFiles = (multiple) => (multiple ? multipleFileRef : singleFileRef).current?.click();
  const startScan = () => {
    setDrawer(false);
    if (currentLib) { setScanTarget({ libId: currentLib.id, newName: "" }); pickFiles(true); } else setScanAsk(true);
  };
  const onScanContinue = ({ libId, newName, multiple }) => {
    setScanTarget({ libId, newName });
    setScanAsk(false);
    pickFiles(multiple);
  };

  // --- OCR existente: mismo flujo (foto → /molds/scan → revisar → guardar) ---
  const processFiles = async (files) => {
    if (files.length === 0) return;
    setScanning(true);
    setTotalSheets(files.length);
    setCurrentSheet(1);
    setProgress(0);

    let allExtractedMolds = [];
    let mainTitle = "";

    for (let i = 0; i < files.length; i++) {
      setCurrentSheet(i + 1);
      setProgress(Math.round(((i) / files.length) * 100));

      try {
        const formData = new FormData();
        formData.append("file", files[i]);
        const r = await api.post("/molds/scan", formData, { headers: { "Content-Type": "multipart/form-data" } });

        if (r.data?.moldes && r.data.moldes.length > 0) {
          allExtractedMolds = [...allExtractedMolds, ...r.data.moldes];
          if (!mainTitle && r.data.titulo) mainTitle = r.data.titulo;
        } else {
          toast.warning(`No se detectaron moldes en la foto ${i + 1}.`);
        }
      } catch (error) {
        toast.error(`Error al leer la foto ${i + 1}`);
      }
    }

    setProgress(100);
    setScanning(false);

    if (allExtractedMolds.length > 0) {
      setBatchTitle(mainTitle);
      setBatchMoldes(allExtractedMolds);
      setBatchOpen(true);
      toast.success(`¡Se extrajeron ${allExtractedMolds.length} moldes!`);
    } else {
      toast.info("Ninguna foto arrojó resultados. Escribe uno a mano.");
      setNewOpen(true);
    }

    if (singleFileRef.current) singleFileRef.current.value = "";
    if (multipleFileRef.current) multipleFileRef.current.value = "";
  };

  const saveBatch = async () => {
    setSaving(true);
    try {
      let libId = scanTarget.libId;
      if (!libId && scanTarget.newName) {
        const lib = await createLibrary(scanTarget.newName);
        if (!lib) throw new Error("lib");
        libId = lib.id;
        setScanTarget({ libId, newName: "" });
      }
      const fallidos = [];
      for (const molde of batchMoldes) {
        const tipoFinal = molde.tipo || "Anillo";
        try { await api.post("/molds", { libreria_id: libId, ...molde, numero: (molde.numero || "").trim(), tipo: tipoFinal }); }
        catch (e) { fallidos.push(`${molde.numero || "sin número"}: ${e.response?.data?.detail || "error"}`); }
      }
      if (fallidos.length) toast.warning(`${fallidos.length} no se guardaron`, { description: fallidos.join(" · "), duration: 10000 });
      if (fallidos.length < batchMoldes.length) toast.success("¡Lista guardada exitosamente!");
      setBatchOpen(false);
      setBatchMoldes([]);
      await loadMolds();
    } catch {
      toast.error("Error al guardar");
    } finally { setSaving(false); }
  };

  const updateBatchItem = (index, field, value) => {
    const nuevos = [...batchMoldes];
    nuevos[index][field] = value;
    setBatchMoldes(nuevos);
  };

  const openNewModal = () => {
    setEditing(null);
    setFormData({ numero: "", tipo: selectedCategory !== "TODOS" ? selectedCategory : "", carrera: "", medida: "", notas: "", foto_url: "" });
    setIsEditMode(true);
    setModalOpen(true);
    if (isMobile) setDrawerOpen(false);
  };

  const openViewModal = (m) => {
    setEditing(m);
    setFormData({ numero: m.numero || "", tipo: m.tipo || "", carrera: m.carrera || "", medida: m.medida || "", notas: m.notas || "", foto_url: m.foto_url || "" });
    setIsEditMode(false);
    setModalOpen(true);
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await api.post("/molds/upload-photo", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setFormData({ ...formData, foto_url: r.data.url });
      toast.success("Foto subida");
    } catch { toast.error("Error al subir foto"); }
    finally { setUploadingPhoto(false); }
  };

  const s = {
    btnPrimary: { background: "linear-gradient(135deg, #f0d391 0%, #d2ab62 50%, #b08033 100%)", color: "#23180a", border: "none", padding: "12px 20px", borderRadius: "8px", fontWeight: "bold", cursor: "pointer", fontSize: "14px" },
    btnSecondary: { background: "var(--m-surface-2)", color: "var(--m-text)", border: "1px solid var(--m-border)", padding: "12px 20px", borderRadius: "8px", cursor: "pointer", fontSize: "14px" },
    modalBg: { position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "var(--m-overlay)", backdropFilter: "blur(5px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: "10px" },
    modal: { background: "var(--m-surface)", padding: "20px", borderRadius: "16px", width: "100%", maxWidth: "600px", border: "1px solid var(--m-border)", maxHeight: "95vh", overflowY: "auto", display: "flex", flexDirection: "column" },
    label: { fontSize: "12px", color: "var(--m-muted)", marginBottom: "6px", display: "block", marginTop: "10px", fontWeight: "bold" },
    input: { width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid var(--m-border)", background: "var(--m-inset)", color: "var(--m-text)", boxSizing: "border-box", fontSize: "15px" },
    textarea: { width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid var(--m-border)", background: "var(--m-inset)", color: "var(--m-text)", boxSizing: "border-box", fontSize: "15px", minHeight: "80px", resize: "vertical" },
    row: { display: "flex", gap: "10px" },
    col: { flex: 1, minWidth: 0 },
    batchCard: { background: "var(--m-inset)", padding: "12px", borderRadius: "8px", border: "1px solid var(--m-border)", marginBottom: "10px" },
  };

  const scanLibName = scanTarget.newName || libraries.find((l) => l.id === scanTarget.libId)?.nombre || "Sin colección";
  const sidebar = (
    <MoldeSidebar f={f} setF={setF} counts={counts} libraries={libraries}
      onNew={() => { setDrawer(false); setNewOpen(true); }} onScan={startScan} onCreateLib={createLibrary} onDeleteLib={deleteLibrary} canPublish={canPublish} onShareCatalog={shareCatalog} />
  );

  return (
    <div className="min-h-full lg:flex lg:gap-6 lg:p-6 pb-40 lg:pb-8 text-[var(--m-text)]" data-testid="molds-page">
      <input type="file" accept="image/*" ref={singleFileRef} className="hidden" onChange={handleSingleFile} data-testid="input-scan-single" />
      <input type="file" accept="image/*" multiple ref={multipleFileRef} className="hidden" onChange={handleMultipleFiles} data-testid="input-scan-multiple" />

      <aside className="hidden lg:block w-[280px] shrink-0 sticky top-6 self-start h-[calc(100dvh-8rem)] rounded-3xl bg-[var(--m-surface)] border border-[#c5a572]/25 backdrop-blur-xl overflow-hidden shadow-[0_20px_60px_-30px_rgba(0,0,0,0.6)]">{sidebar}</aside>

      {drawer && (
        <div className="lg:hidden fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setDrawer(false)} data-testid="mold-drawer">
          <div className="absolute inset-y-0 left-0 w-[86vw] max-w-[320px] bg-[var(--m-inset)] border-r border-[#c5a572]/30 pt-[env(safe-area-inset-top)] animate-in slide-in-from-left duration-300" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setDrawer(false)} aria-label="Cerrar menú" className="absolute top-3 right-3 z-10 w-11 h-11 rounded-full flex items-center justify-center bg-[var(--m-surface-2)]" data-testid="btn-close-mold-drawer"><X className="w-5 h-5" /></button>
            {sidebar}
          </div>
        </div>
      )}

      <section className="flex-1 min-w-0">
        <div className="sticky top-0 lg:top-0 z-30 px-4 lg:px-0 pt-3 pb-3 bg-[var(--m-inset)]/85 lg:bg-transparent backdrop-blur-xl lg:backdrop-blur-0 border-b border-[#c5a572]/15 lg:border-0">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setDrawer(true)} aria-label="Abrir categorías y filtros" className="lg:hidden shrink-0 w-12 h-12 rounded-2xl border border-[var(--m-border)] bg-[var(--m-surface)] flex items-center justify-center" data-testid="btn-open-mold-drawer"><Menu className="w-5 h-5" /></button>
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--m-gold)]" />
              <input value={f.search} onChange={(e) => setF((p) => ({ ...p, search: e.target.value }))} placeholder="Buscar por nombre, número o descripción..."
                className="w-full h-12 lg:h-14 rounded-2xl pl-12 pr-11 bg-[var(--m-surface)] border border-[#c5a572]/30 text-base text-[var(--m-text)] placeholder:text-[var(--m-muted)] focus:outline-none focus:border-[#c5a572] focus:ring-4 focus:ring-[#c5a572]/15 transition-[border-color,box-shadow]" data-testid="mold-search" />
              {f.search && <button type="button" onClick={() => setF((p) => ({ ...p, search: "" }))} aria-label="Borrar búsqueda" className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--m-surface-2)]" data-testid="btn-clear-search"><X className="w-4 h-4" /></button>}
            </div>
          </div>
        </div>

        <div className="px-4 lg:px-0 pt-4">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
            <div>
              <h1 className="font-display text-3xl sm:text-4xl text-[var(--m-text)] leading-tight" data-testid="molds-title">{currentLib?.nombre || (f.cat ? CATEGORY_PLURAL[f.cat] : "Todos los moldes")}</h1>
              <p className="text-sm text-[var(--m-muted)] mt-1"><span className="text-[var(--m-gold)] font-semibold" data-testid="molds-count">{visible.length}</span> moldes encontrados</p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-[var(--m-muted)] flex items-center gap-2">Ordenar:
                <select value={sort} onChange={(e) => setSort(e.target.value)} className="min-h-[44px] rounded-xl border border-[var(--m-border)] bg-[var(--m-surface)] px-3 text-sm text-[var(--m-text)]" data-testid="mold-sort">
                  {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              {canPublish && currentLib && <button type="button" onClick={() => shareCatalog(currentLib)} className="min-h-[44px] px-3 rounded-xl border border-[#c5a572]/40 text-[var(--m-gold)] bg-[var(--m-surface)] flex items-center gap-1.5 text-sm" data-testid="btn-share-current-lib"><Share2 className="w-4 h-4" /> Compartir colección</button>}
              <button type="button" onClick={() => window.print()} className="hidden sm:flex min-h-[44px] px-3 rounded-xl border border-[var(--m-border)] bg-[var(--m-surface)] items-center gap-1.5 text-sm" data-testid="btn-molds-pdf"><FileText className="w-4 h-4" /> PDF</button>
            </div>
          </div>

          {currentLib && !scanning && (
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-[#c5a572]/40 bg-[#c5a572]/5 p-3" data-testid="scan-bar">
              <span className="text-sm text-[var(--m-muted)] flex-1 min-w-[180px]">Se escaneará en: <b className="text-[var(--m-gold)]">{currentLib.nombre}</b>
                <button type="button" onClick={() => setScanAsk(true)} className="ml-2 underline text-[var(--m-gold)] text-xs" data-testid="btn-scan-change-collection">Cambiar</button></span>
              <button type="button" onClick={() => { setScanTarget({ libId: currentLib.id, newName: "" }); pickFiles(false); }} className="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-[var(--m-gold)] border border-[#c5a572]/50 flex items-center gap-1.5" data-testid="btn-scan-single"><Camera className="w-4 h-4" /> 1 Hoja</button>
              <button type="button" onClick={() => { setScanTarget({ libId: currentLib.id, newName: "" }); pickFiles(true); }} className="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-[var(--m-gold)] border border-[#c5a572]/50 flex items-center gap-1.5" data-testid="btn-scan-multi"><Images className="w-4 h-4" /> Varias Hojas</button>
            </div>
          )}

          {scanning && (
            <div className="mb-4 rounded-2xl border border-[#c5a572]/30 bg-[var(--m-surface)] p-4 text-center" data-testid="scan-progress">
              <span className="text-[var(--m-gold)] font-semibold"><Loader2 className="inline animate-spin w-4 h-4 mr-1.5 -mt-0.5" />Procesando hoja {currentSheet} de {totalSheets}...</span>
              <div className="w-full h-1.5 bg-[var(--m-border)] rounded-full mt-3 overflow-hidden"><div className="h-full bg-gradient-to-r from-[#f0d391] via-[#d2ab62] to-[#b08033] transition-[width] duration-300" style={{ width: `${progress}%` }} /></div>
            </div>
          )}

          {loading ? (
            <div className="py-24 flex justify-center"><Loader2 className="w-7 h-7 animate-spin text-[#c5a572]" /></div>
          ) : visible.length ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 min-[1400px]:grid-cols-5 gap-3 sm:gap-4" data-testid="mold-grid">
              {visible.map((m, i) => <MoldeCard key={m.id} mold={m} index={i} onOpen={(x) => setDetailId(x.id)} />)}
            </div>
          ) : (
            <div className="py-20 flex flex-col items-center text-center gap-3" data-testid="molds-empty">
              <Gem className="w-12 h-12 text-[#c5a572]/50" strokeWidth={1.1} />
              <p className="text-[var(--m-muted)] max-w-xs">{molds.length ? "Ningún molde coincide con la búsqueda o los filtros." : "Aún no hay moldes. Crea uno o escanea un listado."}</p>
            </div>
          )}
        </div>
      </section>

      <div className="lg:hidden fixed right-5 bottom-[124px] z-40 flex gap-3">
        <button type="button" onClick={startScan} aria-label="Escanear listado con IA" className="w-14 h-14 rounded-2xl bg-[var(--m-inset)] border border-[#c5a572]/60 text-[var(--m-gold)] shadow-xl flex items-center justify-center active:scale-95 transition-transform" data-testid="fab-scan-mold"><Camera className="w-6 h-6" /></button>
        <button type="button" onClick={() => setNewOpen(true)} aria-label="Nuevo molde" className="btn-gold w-14 h-14 rounded-2xl shadow-xl flex items-center justify-center active:scale-95 transition-transform" data-testid="fab-new-mold"><Plus className="w-7 h-7" /></button>
      </div>

      <ScanCollectionDialog open={scanAsk} onClose={() => setScanAsk(false)} libraries={libraries} defaultLib={currentLib?.id || ""} onContinue={onScanContinue} />
      <NewMoldeDialog open={newOpen} onClose={() => setNewOpen(false)} libraries={libraries} defaultLib={currentLib?.id || ""} defaultCat={f.cat} onCreated={loadMolds} />
      <MoldeDetail moldId={detailId} libraries={libraries} onClose={() => setDetailId(null)} onChanged={loadMolds} onOpenOther={setDetailId} />

      {/* Modal nueva colección */}
      {showNewLib && (
        <div style={s.modalBg} onClick={() => setShowNewLib(false)}>
          <div style={s.modal} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h2 style={{ color: "#c5a572", margin: 0, fontSize: "20px", fontFamily: "'Cormorant Garamond', serif" }}>Nueva Colección</h2>
              <button style={s.closeBtn} onClick={() => setShowNewLib(false)}><X className="w-5 h-5" /></button>
            </div>
            <input autoFocus style={s.input} value={newLibName} onChange={(e) => setNewLibName(e.target.value)} placeholder="Nombre de la colección..." onKeyDown={(e) => e.key === 'Enter' && handleCreateLibrary()} />
            <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
              <button onClick={handleCreateLibrary} style={{ ...s.btnPrimary, flex: 1 }}>Crear</button>
              <button onClick={() => setShowNewLib(false)} style={{ ...s.btnSecondary, flex: 1 }}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal batch OCR */}
      {batchOpen && (
        <div style={s.modalBg} data-testid="scan-review">
          <div style={s.modal}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h2 style={{ color: "#c5a572", margin: 0, fontSize: "20px", fontFamily: "'Cormorant Garamond', serif" }}>Revisar Lista Escaneada</h2>
              <button style={s.closeBtn} onClick={() => setBatchOpen(false)}><X className="w-5 h-5" /></button>
            </div>

            <p style={{ color: "var(--m-muted)", fontSize: "14px", marginBottom: "15px" }}>Se encontraron <b>{batchMoldes.length}</b> moldes. Se guardarán en <b style={{ color: "var(--m-gold)" }} data-testid="scan-review-collection">{scanLibName}</b>. Corrige cualquier error antes de guardar.</p>

            <div style={{ display: "flex", flexDirection: "column" }}>
              {batchMoldes.map((m, idx) => (
                <div key={idx} style={s.batchCard}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                    <span style={{ color: "#c5a572", fontWeight: 700, fontSize: "12px", letterSpacing: "1px" }}>MOLDE {idx + 1}</span>
                    <button onClick={() => setBatchMoldes(batchMoldes.filter((_, i) => i !== idx))} style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: "12px", fontWeight: 700 }}>Quitar</button>
                  </div>
                  <div style={s.row}>
                    <div style={s.col}><label style={s.label}>N° Molde</label><input style={s.input} value={m.numero} onChange={(e) => updateBatchItem(idx, 'numero', e.target.value)} placeholder="Vacío = automático" /></div>
                    <div style={s.col}><label style={s.label}>Medida</label><input style={s.input} value={m.medida} onChange={(e) => updateBatchItem(idx, 'medida', e.target.value)} placeholder="Ej. 10x8" /></div>
                  </div>

                  <label style={s.label}>Tipo de Joya</label>
                  <input style={s.input} value={m.tipo} onChange={(e) => updateBatchItem(idx, 'tipo', e.target.value)} placeholder="Ej. Anillo..." />

                  <label style={s.label}>Carrera / Diseño Completo</label>
                  <textarea style={{...s.textarea, minHeight: "60px"}} value={m.carrera} onChange={(e) => updateBatchItem(idx, 'carrera', e.target.value)} />

                  <label style={s.label}>Notas (Opcional)</label>
                  <input style={s.input} value={m.notas} onChange={(e) => updateBatchItem(idx, 'notas', e.target.value)} />
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: "10px", marginTop: "15px", position: "sticky", bottom: 0, background: "var(--m-surface)", paddingTop: "10px", borderTop: "1px solid var(--m-border)" }}>
              <button onClick={saveBatch} disabled={saving} style={{ ...s.btnPrimary, flex: 2, padding: "15px" }} data-testid="btn-scan-save">
                {saving ? "Guardando..." : `Guardar los ${batchMoldes.length} Moldes`}
              </button>
              <button onClick={() => setBatchOpen(false)} style={{ ...s.btnSecondary, flex: 1 }}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
