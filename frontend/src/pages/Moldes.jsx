import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { FileText, Trash2, FolderOpen, Loader2, Camera, Images, Pencil, Plus, Search, LayoutGrid, X, Star, StarOff, Menu } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

// Hook para detectar móvil
function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 1024);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);
  return isMobile;
}

export default function Moldes() {
  const { user } = useAuth();
  const canPublish = ["admin", "ventas"].includes(user?.role);
  const isMobile = useIsMobile();

  const [drawerOpen, setDrawerOpen] = useState(false);

  const [libraries, setLibraries] = useState([]);
  const [selectedLib, setSelectedLib] = useState(null);
  const [molds, setMolds] = useState([]);
  const [search, setSearch] = useState("");
  const [customCategories, setCustomCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("TODOS");
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newLibName, setNewLibName] = useState("");
  const [showNewLib, setShowNewLib] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [isEditMode, setIsEditMode] = useState(true);
  const [formData, setFormData] = useState({ numero: "", tipo: "", carrera: "", medida: "", notas: "", foto_url: "" });
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef(null);

  const [batchOpen, setBatchOpen] = useState(false);
  const [batchTitle, setBatchTitle] = useState("");
  const [batchMoldes, setBatchMoldes] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSheet, setCurrentSheet] = useState(0);
  const [totalSheets, setTotalSheets] = useState(0);
  const [scanTarget, setScanTarget] = useState({ libId: null, newName: "" });
  const singleFileRef = useRef(null);
  const multipleFileRef = useRef(null);

  const [f, setF] = useState({ search: "", lib: "" });

  const loadLibraries = useCallback(async () => {
    try { const r = await api.get("/libraries"); setLibraries(r.data); } catch { toast.error("Error al cargar colecciones"); }
  }, []);

  useEffect(() => { loadLibraries(); }, [loadLibraries]);

  const loadMolds = useCallback(async () => {
    if (!selectedLib) return;
    try {
      const r = await api.get(`/libraries/${selectedLib.id}/molds`);
      setMolds(r.data);
    } catch { toast.error("Error al cargar moldes"); }
  }, [selectedLib]);

  useEffect(() => { loadMolds(); }, [selectedLib, loadMolds]);

  const dynamicCategories = useMemo(() => {
    const tiposDeMoldes = molds.map(m => m.tipo?.toUpperCase()).filter(Boolean);
    const combinadas = new Set(["TODOS", ...tiposDeMoldes, ...customCategories.map(c => c.toUpperCase())]);
    return Array.from(combinadas);
  }, [molds, customCategories]);

  const handleCreateCategory = () => {
    if (!newCatName.trim()) return;
    setCustomCategories([...customCategories, newCatName.trim()]);
    setNewCatName("");
    setShowNewCat(false);
    toast.success("Categoría agregada");
  };

  const removeCategory = (cat, e) => {
    e.stopPropagation();
    if (cat === "TODOS") return;
    if (window.confirm(`¿Quitar la categoría "${cat}"?`)) {
      setCustomCategories(customCategories.filter(c => c !== cat));
      if (selectedCategory === cat) setSelectedCategory("TODOS");
    }
  };

  const createLibrary = async (name) => {
    try {
      const r = await api.post("/libraries", { nombre: name });
      await loadLibraries();
      return r.data;
    } catch { toast.error("Error al crear colección"); return null; }
  };

  const handleCreateLibrary = async () => {
    if (!newLibName.trim()) return toast.error("Escribe un nombre");
    const lib = await createLibrary(newLibName);
    if (lib) {
      setNewLibName("");
      setShowNewLib(false);
      toast.success("Carpeta creada");
    }
  };

  const deleteLibrary = async (lib) => {
    if (!window.confirm(`¿Borrar la colección "${lib.nombre}"? Sus moldes NO se borran, quedan en "Sin colección".`)) return;
    try {
      await api.delete(`/libraries/${lib.id}`);
      if (selectedLib?.id === lib.id) setSelectedLib(null);
      await Promise.all([loadLibraries(), loadMolds()]);
      toast.success("Colección eliminada");
    } catch { toast.error("Error al borrar"); }
  };

  const startScan = (multiple = false) => {
    if (!selectedLib) {
      toast.error("Primero selecciona una colección");
      return;
    }
    setScanTarget({ libId: selectedLib.id, newName: "" });
    if (multiple) multipleFileRef.current?.click();
    else singleFileRef.current?.click();
    if (isMobile) setDrawerOpen(false);
  };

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
      openNewModal();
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
        if (molde.numero?.trim()) {
          const tipoFinal = molde.tipo || "General";
          try {
            await api.post("/molds", { libreria_id: libId || selectedLib.id, ...molde, tipo: tipoFinal });
          } catch { fallidos.push(molde.numero); }
        } else {
          fallidos.push("(sin número)");
        }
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

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.numero.trim()) return toast.error("El número es obligatorio");
    setSaving(true);
    try {
      if (editing) await api.put(`/molds/${editing.id}`, formData);
      else await api.post("/molds", { libreria_id: selectedLib.id, ...formData });
      await loadMolds();
      setModalOpen(false);
      toast.success("Molde guardado");
    } catch { toast.error("Error al guardar"); }
    finally { setSaving(false); }
  };

  const handleDeleteMold = async (id, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm("¿Borrar este molde?")) return;
    try {
      await api.delete(`/molds/${id}`);
      await loadMolds();
      toast.success("Molde borrado");
    } catch { toast.error("Error al borrar"); }
  };

  const shareCatalog = () => {
    const url = `${window.location.origin}/catalogo${selectedLib ? `?c=${selectedLib.id}` : ""}`;
    navigator.clipboard.writeText(url);
    toast.success("Enlace copiado al portapapeles");
  };

  const filteredMolds = useMemo(() => {
    const q = (f.search || search).toLowerCase();
    return molds.filter(m => {
      const matchSearch = !q || (m.numero || "").toLowerCase().includes(q) || (m.tipo || "").toLowerCase().includes(q) || (m.carrera || "").toLowerCase().includes(q);
      const matchType = selectedCategory === "TODOS" || (m.tipo || "").toUpperCase() === selectedCategory;
      return matchSearch && matchType;
    });
  }, [molds, f.search, search, selectedCategory]);

  // --- Estilos ---
  const s = {
    page: { minHeight: "100vh", background: "#0a0a0a", color: "#e5e5e5", fontFamily: "'Inter', sans-serif" },
    layout: { display: "flex", minHeight: "100vh" },
    
    sidebar: { 
      width: "280px", 
      background: "#000000", 
      borderRight: "1px solid #1a1a1a", 
      padding: "20px 0", 
      display: "flex", 
      flexDirection: "column", 
      position: isMobile ? "fixed" : "fixed",
      height: "100vh", 
      overflowY: "auto",
      zIndex: isMobile ? 100 : 40,
      transform: isMobile ? (drawerOpen ? "translateX(0)" : "translateX(-100%)") : "translateX(0)",
      transition: "transform 0.3s ease",
      left: 0,
      top: 0,
    },
    sidebarHeader: { padding: "0 20px 20px 20px", borderBottom: "1px solid #1a1a1a", marginBottom: "15px" },
    sidebarTitle: { fontSize: "24px", fontFamily: "'Cormorant Garamond', serif", fontWeight: 700, color: "#c5a572", margin: "0 0 15px 0", letterSpacing: "1px" },
    sidebarSection: { padding: "0 20px", marginBottom: "20px" },
    sidebarSectionTitle: { fontSize: "11px", fontWeight: 700, color: "#888", textTransform: "uppercase", letterSpacing: "1.5px", marginBottom: "10px" },
    sidebarItem: (isActive) => ({
      display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 15px", borderRadius: "8px",
      background: isActive ? "linear-gradient(135deg, #c5a572 0%, #a08050 100%)" : "transparent",
      color: isActive ? "#000" : "#e5e5e5", cursor: "pointer", fontSize: "14px", fontWeight: isActive ? 600 : 400,
      transition: "all 0.2s", marginBottom: "2px"
    }),
    sidebarItemLeft: { display: "flex", alignItems: "center", gap: "10px" },
    sidebarBtn: { background: "transparent", border: "none", color: "inherit", cursor: "pointer", padding: "4px", display: "flex", alignItems: "center" },
    
    main: { 
      flex: 1, 
      marginLeft: isMobile ? "0" : "280px", 
      padding: isMobile ? "20px 15px" : "30px 40px", 
      paddingBottom: "100px",
      width: "100%",
    },
    header: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "25px", gap: "10px", flexWrap: "wrap" },
    headerLeft: { display: "flex", alignItems: "center", gap: "12px", flex: 1, minWidth: 0 },
    headerTitle: { fontSize: isMobile ? "24px" : "32px", fontFamily: "'Cormorant Garamond', serif", fontWeight: 700, color: "#fff", margin: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
    headerSubtitle: { fontSize: "14px", color: "#888", margin: "5px 0 0 0" },
    
    searchBox: { display: "flex", alignItems: "center", background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: "30px", padding: "12px 20px", gap: "12px", marginBottom: "25px" },
    searchInput: { flex: 1, background: "transparent", border: "none", outline: "none", color: "#e5e5e5", fontSize: "15px", minWidth: 0 },
    
    btnPrimary: { background: "linear-gradient(135deg, #c5a572 0%, #a08050 100%)", color: "#000", border: "none", padding: "10px 20px", borderRadius: "20px", fontWeight: 700, cursor: "pointer", fontSize: "13px" },
    btnSecondary: { background: "#1a1a1a", color: "#e5e5e5", border: "1px solid #2a2a2a", padding: "10px 20px", borderRadius: "20px", cursor: "pointer", fontSize: "13px", whiteSpace: "nowrap" },
    btnScan: { flex: 1, padding: "14px", borderRadius: "12px", border: "1px dashed #c5a572", background: "#0a0a0a", color: "#c5a572", fontWeight: 600, cursor: "pointer", textAlign: "center", display: "flex", justifyContent: "center", alignItems: "center", gap: "8px", fontSize: "14px" },
    
    grid: { display: "grid", gridTemplateColumns: isMobile ? "repeat(2, 1fr)" : "repeat(auto-fill, minmax(180px, 1fr))", gap: isMobile ? "12px" : "20px" },
    productCard: { background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: "12px", overflow: "hidden", cursor: "pointer", transition: "all 0.2s", position: "relative" },
    productImg: { width: "100%", aspectRatio: "1", objectFit: "cover", background: "#0a0a0a" },
    productImgPlaceholder: { width: "100%", aspectRatio: "1", background: "linear-gradient(135deg, #1a1a1a 0%, #2a2a2a 100%)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "32px", fontWeight: 700, color: "#c5a572" },
    productInfo: { padding: "12px" },
    productNum: { color: "#c5a572", fontWeight: 700, fontSize: "13px", fontFamily: "monospace" },
    productTitle: { fontSize: "13px", fontWeight: 600, color: "#fff", marginTop: "4px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
    productSub: { fontSize: "12px", color: "#888", marginTop: "2px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
    deleteBtn: { position: "absolute", top: "8px", right: "8px", background: "rgba(0,0,0,0.7)", borderRadius: "50%", padding: "6px", border: "none", color: "#fff", cursor: "pointer", zIndex: 2 },
    
    modalBg: { position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.85)", backdropFilter: "blur(10px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999, padding: "20px" },
    modal: { background: "#1a1a1a", padding: "25px", borderRadius: "16px", width: "100%", maxWidth: "600px", border: "1px solid #2a2a2a", maxHeight: "85vh", display: "flex", flexDirection: "column" },
    modalScroll: { overflowY: "auto", flex: 1, paddingRight: "10px" },
    closeBtn: { background: "#2a2a2a", border: "none", borderRadius: "50%", width: "36px", height: "36px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#e5e5e5" },
    
    label: { fontSize: "12px", color: "#888", marginBottom: "6px", display: "block", marginTop: "12px", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" },
    input: { width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #2a2a2a", background: "#0a0a0a", color: "#e5e5e5", boxSizing: "border-box", fontSize: "14px" },
    textarea: { width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid #2a2a2a", background: "#0a0a0a", color: "#e5e5e5", boxSizing: "border-box", fontSize: "14px", minHeight: "80px", resize: "vertical" },
    row: { display: "flex", gap: "12px" },
    col: { flex: 1, minWidth: 0 },
    
    batchCard: { background: "#0a0a0a", padding: "15px", borderRadius: "10px", border: "1px solid #2a2a2a", marginBottom: "12px" },
    progressBar: { width: "100%", height: "4px", background: "#2a2a2a", borderRadius: "2px", marginTop: "10px", overflow: "hidden" },
    progressFill: { height: "100%", background: "linear-gradient(135deg, #c5a572 0%, #a08050 100%)", width: `${progress}%`, transition: "width 0.3s ease" },
    
    fab: { position: "fixed", bottom: "30px", right: "30px", background: "linear-gradient(135deg, #c5a572 0%, #a08050 100%)", color: "#000", width: "60px", height: "60px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 8px 25px rgba(197,165,114,0.4)", zIndex: 50, border: "none", cursor: "pointer" },
    
    photoPreview: { width: "100%", maxHeight: "200px", objectFit: "cover", borderRadius: "10px", marginTop: "10px", border: "1px solid #2a2a2a" },
    btnPhoto: { background: "#0a0a0a", color: "#e5e5e5", border: "1px dashed #c5a572", padding: "12px", borderRadius: "10px", cursor: "pointer", width: "100%", marginTop: "10px", display: "flex", justifyContent: "center", alignItems: "center", gap: "8px", fontSize: "14px" },
    
    readContainer: { background: "#0a0a0a", border: "1px solid #2a2a2a", borderRadius: "10px", padding: "15px", marginBottom: "12px" },
    readLabel: { fontSize: "11px", color: "#c5a572", textTransform: "uppercase", marginBottom: "6px", display: "block", fontWeight: 700, letterSpacing: "1px" },
    readValue: { fontSize: "15px", color: "#e5e5e5", whiteSpace: "pre-wrap" },
  };

  // --- Sidebar ---
  const sidebar = (
    <div style={s.sidebar}>
      <div style={s.sidebarHeader}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "15px" }}>
          <h1 style={{ ...s.sidebarTitle, margin: 0 }}>💎 MOLDES</h1>
          {isMobile && (
            <button onClick={() => setDrawerOpen(false)} style={{ background: "transparent", border: "none", color: "#c5a572", cursor: "pointer", padding: "8px" }}>
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        <button onClick={openNewModal} style={{ ...s.btnPrimary, width: "100%", marginBottom: "8px" }}>
          <Plus className="w-4 h-4 inline mr-2" />Nuevo molde
        </button>
        <button onClick={() => startScan(false)} style={{ ...s.btnSecondary, width: "100%", fontSize: "12px", padding: "8px" }}>
          <Camera className="w-3 h-3 inline mr-2" />Escanear listado
        </button>
      </div>

      <div style={s.sidebarSection}>
        <div style={s.sidebarSectionTitle}>Categorías</div>
        <div onClick={() => setSelectedCategory("TODOS")} style={s.sidebarItem(selectedCategory === "TODOS")}>
          <div style={s.sidebarItemLeft}>
            <LayoutGrid className="w-4 h-4" />
            <span>Todos los moldes</span>
          </div>
          <span style={{ fontSize: "12px", opacity: 0.7 }}>{molds.length}</span>
        </div>
        {dynamicCategories.filter(c => c !== "TODOS").map(cat => (
          <div key={cat} onClick={() => setSelectedCategory(cat)} style={s.sidebarItem(selectedCategory === cat)}>
            <div style={s.sidebarItemLeft}>
              <span style={{ fontSize: "16px" }}>{cat === "ANILLOS" ? "💍" : cat === "CORONAS" ? "👑" : cat === "ARETES" ? "✨" : "📦"}</span>
              <span>{cat}</span>
            </div>
            <button onClick={(e) => removeCategory(cat, e)} style={s.sidebarBtn}>
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
        <div onClick={() => setShowNewCat(true)} style={{ ...s.sidebarItem(false), border: "1px dashed #c5a572", marginTop: "8px" }}>
          <div style={s.sidebarItemLeft}>
            <Plus className="w-4 h-4" />
            <span style={{ color: "#c5a572" }}>Nueva categoría</span>
          </div>
        </div>
      </div>

      <div style={s.sidebarSection}>
        <div style={s.sidebarSectionTitle}>Colecciones</div>
        <div onClick={() => setSelectedLib(null)} style={s.sidebarItem(!selectedLib)}>
          <div style={s.sidebarItemLeft}>
            <FolderOpen className="w-4 h-4" />
            <span>Todas las colecciones</span>
          </div>
        </div>
        {libraries.map(lib => (
          <div key={lib.id} style={s.sidebarItem(selectedLib?.id === lib.id)}>
            <div onClick={() => setSelectedLib(lib)} style={{ flex: 1, display: "flex", alignItems: "center", gap: "10px" }}>
              <FolderOpen className="w-4 h-4" />
              <span>{lib.nombre}</span>
            </div>
            <button onClick={() => deleteLibrary(lib)} style={s.sidebarBtn}>
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
        <div onClick={() => setShowNewLib(true)} style={{ ...s.sidebarItem(false), border: "1px dashed #c5a572", marginTop: "8px" }}>
          <div style={s.sidebarItemLeft}>
            <Plus className="w-4 h-4" />
            <span style={{ color: "#c5a572" }}>Nueva colección</span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div style={s.page}>
      <div style={s.layout}>
        {sidebar}

        {/* Overlay en móvil cuando el drawer está abierto */}
        {isMobile && drawerOpen && (
          <div 
            style={{ 
              position: "fixed", 
              inset: 0, 
              background: "rgba(0,0,0,0.5)", 
              zIndex: 90,
            }}
            onClick={() => setDrawerOpen(false)}
          />
        )}

        <div style={s.main}>
          {/* Header */}
          <div style={s.header}>
            <div style={s.headerLeft}>
              {isMobile && (
                <button 
                  onClick={() => setDrawerOpen(true)} 
                  style={{ 
                    background: "#1a1a1a", 
                    border: "1px solid #2a2a2a", 
                    borderRadius: "8px", 
                    width: "40px", 
                    height: "40px", 
                    display: "flex", 
                    alignItems: "center", 
                    justifyContent: "center", 
                    cursor: "pointer",
                    color: "#c5a572",
                    flexShrink: 0,
                  }}
                >
                  <Menu className="w-5 h-5" />
                </button>
              )}
              <div style={{ minWidth: 0 }}>
                <h1 style={s.headerTitle}>{selectedLib ? selectedLib.nombre : "Catálogo de Moldes"}</h1>
                <p style={s.headerSubtitle}>{selectedLib ? `${filteredMolds.length} moldes` : "Selecciona una colección"}</p>
              </div>
            </div>
            {selectedLib && !isMobile && (
              <div style={{ display: "flex", gap: "10px" }}>
                <button style={s.btnSecondary} onClick={shareCatalog}>🔗 Compartir</button>
                <button style={s.btnSecondary} onClick={() => window.print()}><FileText className="inline w-4 h-4 mr-1.5" />PDF</button>
              </div>
            )}
          </div>

          {/* Search */}
          <div style={s.searchBox}>
            <Search className="w-5 h-5" style={{ color: "#888", flexShrink: 0 }} />
            <input style={s.searchInput} placeholder="Buscar por nombre, número o descripción..." value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button onClick={() => setSearch("")} style={{ background: "transparent", border: "none", color: "#888", cursor: "pointer", flexShrink: 0 }}>
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Botones de escaneo */}
          {selectedLib && !scanning && (
            <div style={{ display: "flex", gap: "12px", marginBottom: "25px" }}>
              <div style={s.btnScan} onClick={() => startScan(false)}>
                <Camera className="w-4 h-4" />1 Hoja
                <input type="file" accept="image/*" ref={singleFileRef} style={{ display: "none" }} onChange={(e) => processFiles(Array.from(e.target.files))} />
              </div>
              <div style={s.btnScan} onClick={() => startScan(true)}>
                <Images className="w-4 h-4" />Varias Hojas
                <input type="file" accept="image/*" multiple ref={multipleFileRef} style={{ display: "none" }} onChange={(e) => processFiles(Array.from(e.target.files))} />
              </div>
            </div>
          )}

          {/* Scanning progress */}
          {scanning && (
            <div style={{ background: "#1a1a1a", padding: "20px", borderRadius: "12px", border: "1px solid #2a2a2a", marginBottom: "25px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                <span style={{ color: "#c5a572", fontWeight: 700, fontSize: "14px" }}>
                  <Loader2 className="inline animate-spin w-4 h-4 mr-2" />
                  Procesando hoja {currentSheet} de {totalSheets}
                </span>
                <span style={{ color: "#888", fontSize: "13px" }}>{progress}%</span>
              </div>
              <div style={s.progressBar}><div style={s.progressFill}></div></div>
            </div>
          )}

          {/* Grid de moldes */}
          {selectedLib && (
            <>
              <div style={s.grid}>
                {filteredMolds.map((m) => (
                  <div key={m.id} style={s.productCard} onClick={() => openViewModal(m)}>
                    <button style={s.deleteBtn} onClick={(e) => handleDeleteMold(m.id, e)}>
                      <Trash2 className="w-3 h-3" />
                    </button>
                    {m.foto_url ? (
                      <img src={m.foto_url} alt={m.numero} style={s.productImg} />
                    ) : (
                      <div style={s.productImgPlaceholder}>{m.numero?.charAt(0) || "?"}</div>
                    )}
                    <div style={s.productInfo}>
                      <div style={s.productNum}>#{m.numero}</div>
                      <div style={s.productTitle}>{m.tipo || "Sin tipo"}</div>
                      <div style={s.productSub}>{m.carrera || m.medida || "Sin diseño"}</div>
                    </div>
                  </div>
                ))}
              </div>

              {filteredMolds.length === 0 && (
                <div style={{ textAlign: "center", padding: "60px 20px", color: "#888" }}>
                  <FolderOpen className="w-16 h-16 mx-auto mb-4" style={{ opacity: 0.3 }} />
                  <p style={{ fontSize: "16px", marginBottom: "8px" }}>No hay moldes en esta categoría</p>
                  <p style={{ fontSize: "13px" }}>Crea uno nuevo o escanea un listado</p>
                </div>
              )}
            </>
          )}

          {/* Si no hay colección seleccionada */}
          {!selectedLib && (
            <div style={{ textAlign: "center", padding: "60px 20px" }}>
              <FolderOpen className="w-20 h-20 mx-auto mb-4" style={{ color: "#c5a572", opacity: 0.5 }} />
              <h2 style={{ fontSize: "24px", color: "#fff", marginBottom: "10px", fontFamily: "'Cormorant Garamond', serif" }}>Selecciona una colección</h2>
              <p style={{ color: "#888", fontSize: "14px", marginBottom: "30px" }}>Abre el menú ☰ y elige una colección</p>
              <button onClick={() => setShowNewLib(true)} style={s.btnPrimary}>
                <Plus className="inline w-4 h-4 mr-2" />Nueva colección
              </button>
            </div>
          )}
        </div>
      </div>

      {/* FAB */}
      {selectedLib && (
        <button style={s.fab} onClick={openNewModal}>
          <Plus className="w-6 h-6" />
        </button>
      )}

      {/* Modal nueva categoría */}
      {showNewCat && (
        <div style={s.modalBg} onClick={() => setShowNewCat(false)}>
          <div style={s.modal} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h2 style={{ color: "#c5a572", margin: 0, fontSize: "20px", fontFamily: "'Cormorant Garamond', serif" }}>Nueva Categoría</h2>
              <button style={s.closeBtn} onClick={() => setShowNewCat(false)}><X className="w-5 h-5" /></button>
            </div>
            <input autoFocus style={s.input} placeholder="Ej. Anillos, Coronas, Aretes..." value={newCatName} onChange={(e) => setNewCatName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleCreateCategory()} />
            <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
              <button onClick={handleCreateCategory} style={{ ...s.btnPrimary, flex: 1 }}>Crear</button>
              <button onClick={() => setShowNewCat(false)} style={{ ...s.btnSecondary, flex: 1 }}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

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
        <div style={s.modalBg}>
          <div style={s.modal}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h2 style={{ color: "#c5a572", margin: 0, fontSize: "20px", fontFamily: "'Cormorant Garamond', serif" }}>Revisar Lista Escaneada</h2>
              <button style={s.closeBtn} onClick={() => setBatchOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <div style={{ background: "#0a0a0a", padding: "15px", borderRadius: "10px", marginBottom: "15px", borderLeft: "3px solid #c5a572" }}>
              <label style={{ ...s.label, marginTop: 0 }}>Título de la Hoja</label>
              <input style={s.input} value={batchTitle} onChange={(e) => setBatchTitle(e.target.value)} placeholder="Ej. Anillo Graduación" />
            </div>
            <p style={{ color: "#888", fontSize: "13px", marginBottom: "15px" }}>Se encontraron <b style={{ color: "#c5a572" }}>{batchMoldes.length}</b> moldes. Revisa y edita antes de guardar.</p>
            <div style={{ ...s.modalScroll, display: "flex", flexDirection: "column" }}>
              {batchMoldes.map((m, idx) => (
                <div key={idx} style={s.batchCard}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                    <span style={{ color: "#c5a572", fontWeight: 700, fontSize: "12px", letterSpacing: "1px" }}>MOLDE {idx + 1}</span>
                    <button onClick={() => setBatchMoldes(batchMoldes.filter((_, i) => i !== idx))} style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: "12px", fontWeight: 700 }}>Quitar</button>
                  </div>
                  <div style={s.row}>
                    <div style={s.col}><label style={s.label}>N°</label><input style={s.input} value={m.numero || ""} onChange={(e) => updateBatchItem(idx, 'numero', e.target.value)} /></div>
                    <div style={s.col}><label style={s.label}>Medida</label><input style={s.input} value={m.medida || ""} onChange={(e) => updateBatchItem(idx, 'medida', e.target.value)} placeholder="Ej. 10x8" /></div>
                  </div>
                  <label style={s.label}>Tipo</label>
                  <input style={s.input} value={m.tipo || ""} onChange={(e) => updateBatchItem(idx, 'tipo', e.target.value)} placeholder="Ej. Anillo..." />
                  <label style={s.label}>Carrera / Diseño</label>
                  <textarea style={s.textarea} value={m.carrera || ""} onChange={(e) => updateBatchItem(idx, 'carrera', e.target.value)} />
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: "10px", marginTop: "20px", paddingTop: "15px", borderTop: "1px solid #2a2a2a" }}>
              <button onClick={saveBatch} disabled={saving} style={{ ...s.btnPrimary, flex: 2, padding: "14px" }}>
                {saving ? "Guardando..." : `Guardar ${batchMoldes.length} Moldes`}
              </button>
              <button onClick={() => setBatchOpen(false)} style={{ ...s.btnSecondary, flex: 1 }}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal molde (nuevo/editar/ver) */}
      {modalOpen && (
        <div style={s.modalBg} onClick={() => setModalOpen(false)}>
          <div style={s.modal} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h2 style={{ color: "#c5a572", margin: 0, fontSize: "20px", fontFamily: "'Cormorant Garamond', serif" }}>{editing ? (isEditMode ? "Editar Molde" : "Detalles del Molde") : "Nuevo Molde"}</h2>
              <button style={s.closeBtn} onClick={() => setModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <div style={s.modalScroll}>
              {!isEditMode && editing ? (
                <div>
                  {formData.foto_url && <img src={formData.foto_url} alt="Molde" style={s.photoPreview} />}
                  <div style={{...s.readContainer, marginTop: formData.foto_url ? "15px" : "0"}}>
                    <span style={s.readLabel}>Número</span>
                    <div style={{ ...s.readValue, fontSize: "28px", color: "#c5a572", fontWeight: 700, fontFamily: "monospace" }}>{formData.numero}</div>
                  </div>
                  <div style={s.readContainer}><span style={s.readLabel}>Tipo</span><div style={s.readValue}>{formData.tipo || "-"}</div></div>
                  <div style={s.readContainer}><span style={s.readLabel}>Carrera / Diseño</span><div style={s.readValue}>{formData.carrera || "-"}</div></div>
                  <div style={s.row}>
                    <div style={{...s.readContainer, flex: 1}}><span style={s.readLabel}>Medida</span><div style={s.readValue}>{formData.medida || "-"}</div></div>
                    <div style={{...s.readContainer, flex: 1}}><span style={s.readLabel}>Notas</span><div style={s.readValue}>{formData.notas || "-"}</div></div>
                  </div>
                  <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
                    <button style={{ ...s.btnPrimary, flex: 1 }} onClick={() => setIsEditMode(true)}><Pencil className="inline w-4 h-4 mr-2" />Editar</button>
                    <button style={{ ...s.btnSecondary, flex: 1 }} onClick={() => setModalOpen(false)}>Cerrar</button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSave}>
                  <label style={s.label}>Foto del Molde (Opcional)</label>
                  {formData.foto_url && <img src={formData.foto_url} alt="Molde" style={s.photoPreview} />}
                  <button type="button" style={s.btnPhoto} onClick={() => photoInputRef.current?.click()} disabled={uploadingPhoto}>
                    {uploadingPhoto ? "Subiendo..." : "📷 Subir / Cambiar foto"}
                  </button>
                  <input type="file" accept="image/*" ref={photoInputRef} style={{ display: "none" }} onChange={handlePhotoUpload} disabled={uploadingPhoto} />

                  <div style={s.row}>
                    <div style={s.col}><label style={s.label}>Número *</label><input style={s.input} required value={formData.numero} onChange={(e) => setFormData({...formData, numero: e.target.value})} /></div>
                    <div style={s.col}><label style={s.label}>Tipo</label><input style={s.input} value={formData.tipo} onChange={(e) => setFormData({...formData, tipo: e.target.value})} placeholder="Anillo, Dije..." /></div>
                  </div>
                  <label style={s.label}>Carrera / Diseño</label>
                  <textarea style={s.textarea} value={formData.carrera} onChange={(e) => setFormData({...formData, carrera: e.target.value})} />
                  <div style={s.row}>
                    <div style={s.col}><label style={s.label}>Medida</label><input style={s.input} value={formData.medida} onChange={(e) => setFormData({...formData, medida: e.target.value})} /></div>
                    <div style={s.col}><label style={s.label}>Notas</label><input style={s.input} value={formData.notas} onChange={(e) => setFormData({...formData, notas: e.target.value})} /></div>
                  </div>
                  <div style={{ display: "flex", gap: "10px", marginTop: "25px" }}>
                    <button type="submit" style={{ ...s.btnPrimary, flex: 1 }} disabled={saving || uploadingPhoto}>{saving ? "..." : "Guardar"}</button>
                    <button type="button" style={{ ...s.btnSecondary, flex: 1 }} onClick={() => editing ? setIsEditMode(false) : setModalOpen(false)}>Cancelar</button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
