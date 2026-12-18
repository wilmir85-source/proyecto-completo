import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { Toaster } from "sonner";
import { ThemeProvider, useTheme } from "@/context/ThemeContext";

const ThemedToaster = () => (
  <Toaster 
    theme={useTheme().applied} 
    position="top-center" 
    richColors 
    className="z-[999999]" 
    toastOptions={{ 
      style: { 
        marginTop: 'calc(env(safe-area-inset-top) + 1rem)' 
      } 
    }} 
  />
);

import Login from "@/pages/Login";
import RecuperarPassword from "@/pages/RecuperarPassword";
import Register from "@/pages/Register";
import Layout from "@/components/Layout";
import Dashboard from "@/pages/Dashboard";
import Tablero from "@/pages/Tablero";
import Tareas from "@/pages/Tareas";
import Clientes from "@/pages/Clientes";
import JarvisHUD from "@/pages/JarvisHUD";
import Produccion from "@/pages/Produccion";
import MisTrabajos from "@/pages/MisTrabajos";
import Importaciones from "@/pages/Importaciones";
import { canSeeImports } from "@/lib/nav";
import Ventas from "@/pages/Ventas";
import Equipo from "@/pages/Equipo";
import IPhone from "@/pages/IPhone";
import Inventario from "@/pages/Inventario";
import MiJoyeria from "@/pages/MiJoyeria";
import Seguimiento from "@/pages/Seguimiento";
import Historial from "@/pages/Historial";
import Moldes from "@/pages/Moldes";
import CatalogoPublico from "@/pages/CatalogoPublico";
import Solicitudes from "@/pages/Solicitudes";
import ProformaImportacion from "@/pages/ProformaImportacion";
import Recibos from "@/pages/Recibos";
import Requisiciones from "@/pages/Requisiciones";
import Recordatorios from "@/pages/Recordatorios";
import { Loader2 } from "lucide-react";

const ADMIN_VENTAS = ["admin", "ventas"];
const ADMIN_ONLY = ["admin"];

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#c5a572]" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function RoleGate({ roles, children }) {
  const { user } = useAuth();
  return roles.includes(user?.role) ? children : <Navigate to="/" replace />;
}

function ImportsGate({ children }) {
  const { user } = useAuth();
  return canSeeImports(user) ? children : <Navigate to="/" replace />;
}

// CANDADO A PRUEBA DE FALLOS
function MoldesGate({ children }) {
  const { user } = useAuth();
  
  const userHasDepto = (searchTerms) => {
    const d = user?.departamento;
    if (!d) return false;
    const dStr = Array.isArray(d) ? d.join(" ") : String(d);
    return searchTerms.some(term => dStr.toLowerCase().includes(term));
  };

  const tieneAcceso = ["admin", "ventas"].includes(user?.role) || 
                      userHasDepto(["cera", "inyec"]);
                      
  return tieneAcceso ? children : <Navigate to="/" replace />;
}

function PublicOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <ThemeProvider>
    <AuthProvider>
      <BrowserRouter>
        <ThemedToaster />
        <Routes>
          <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
          <Route path="/seguimiento/:token" element={<Seguimiento />} />
          <Route path="/catalogo" element={<CatalogoPublico />} />
          <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
          <Route path="/recuperar" element={<PublicOnly><RecuperarPassword /></PublicOnly>} />
          
          <Route element={<Protected><Layout /></Protected>}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/pedidos" element={<Tablero />} />
            <Route path="/produccion" element={<Produccion />} />
            <Route path="/mis-trabajos" element={<MisTrabajos />} />
            <Route path="/importaciones" element={<ImportsGate><Importaciones /></ImportsGate>} />
            <Route path="/ventas" element={<RoleGate roles={ADMIN_VENTAS}><Ventas /></RoleGate>} />
            <Route path="/tareas" element={<Tareas />} />
            <Route path="/clientes" element={<RoleGate roles={ADMIN_VENTAS}><Clientes /></RoleGate>} />
            <Route path="/equipo" element={<RoleGate roles={ADMIN_ONLY}><Equipo /></RoleGate>} />
            <Route path="/iphone" element={<IPhone />} />
            <Route path="/inventario" element={<Inventario />} />
            <Route path="/mi-joyeria" element={<RoleGate roles={ADMIN_ONLY}><MiJoyeria /></RoleGate>} />
            <Route path="/jarvis" element={<JarvisHUD />} />
            <Route path="/historial" element={<RoleGate roles={ADMIN_VENTAS}><Historial /></RoleGate>} />
            <Route path="/requisiciones" element={<Requisiciones />} />
            <Route path="/requisiciones/:id" element={<Requisiciones />} />
            <Route path="/moldes" element={<MoldesGate><Moldes /></MoldesGate>} />
            <Route path="/recibos" element={<RoleGate roles={ADMIN_VENTAS}><Recibos /></RoleGate>} />
            <Route path="/proformas" element={<RoleGate roles={ADMIN_VENTAS}><ProformaImportacion /></RoleGate>} />
            <Route path="/solicitudes" element={<RoleGate roles={ADMIN_VENTAS}><Solicitudes /></RoleGate>} />
            <Route path="/recordatorios" element={<RoleGate roles={ADMIN_VENTAS}><Recordatorios /></RoleGate>} />
          </Route>
          
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
    </ThemeProvider>
  );
}
