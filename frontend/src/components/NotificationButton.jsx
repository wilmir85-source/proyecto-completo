import { useState, useEffect } from "react";
import { Bell, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { pushSupported, syncPush } from "@/lib/push";

export const NotificationButton = () => {
  const [status, setStatus] = useState("loading");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!pushSupported()) {
      setStatus("unsupported");
      setErrorMsg("Tu dispositivo no soporta notificaciones, o no has instalado la app en la pantalla de inicio.");
      return;
    }
    syncPush(false).then(setStatus).catch(() => setStatus("ready"));
  }, []);

  const subscribe = async () => {
    setStatus("loading");
    setErrorMsg("");
    const timeoutId = setTimeout(() => {
      setStatus("error");
      setErrorMsg("El servidor está tardando mucho en responder. Revisa tu conexión a internet o intenta de nuevo.");
    }, 15000);
    try {
      const r = await syncPush(true);
      clearTimeout(timeoutId);
      if (r === "denied") {
        setStatus("error");
        setErrorMsg("Permiso denegado. Ve a Ajustes de tu celular > Notificaciones > Mundo de Joyas y actívalas.");
        return;
      }
      setStatus(r);
      if (r === "subscribed") toast.success("¡Notificaciones activadas en este equipo! Puedes activarlas también en tu otro celular o computadora.");
    } catch (error) {
      clearTimeout(timeoutId);
      setStatus("error");
      setErrorMsg(`Error: ${error.name || "Desconocido"} - ${error.message || "Fallo al conectar"}`);
    }
  };

  const sendTest = async () => {
    try {
      await api.post('/notifications/test');
      toast.success("Notificación enviada. Revisa tu pantalla.");
    } catch (error) {
      toast.error("No se pudo enviar la prueba. Toca «Activar Notificaciones» otra vez.");
    }
  };

  return (
    <div className="bg-zinc-900 border border-white/10 rounded-xl p-4 flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Bell className="w-5 h-5 text-[#c5a572]" />
        <h3 className="font-medium text-white">Notificaciones Push</h3>
      </div>
      
      {status === "loading" && (
        <div className="text-zinc-400 text-sm flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin"/> Procesando...
        </div>
      )}

      {(status === "error" || status === "unsupported") && (
        <div className="text-red-400 text-xs flex flex-col gap-1 bg-red-950/30 p-3 rounded-lg border border-red-500/20">
          <div className="flex items-center gap-1 font-medium"><AlertTriangle className="w-3 h-3"/> Aviso</div>
          <div>{errorMsg}</div>
          <button onClick={() => setStatus("ready")} className="text-white underline mt-2 text-left font-medium">Reintentar</button>
        </div>
      )}

      {status === "ready" && (
        <>
          <p className="text-xs text-zinc-400">Activa las notificaciones para que Jarvis te recuerde los pedidos.</p>
          <button onClick={subscribe} data-testid="btn-enable-push" className="bg-amber-600 hover:bg-[#c5a572] text-black font-medium py-2 rounded-lg flex items-center justify-center gap-2 transition-colors">
            <Bell className="w-4 h-4" /> Activar Notificaciones
          </button>
        </>
      )}

      {status === "subscribed" && (
        <>
          <p className="text-xs text-emerald-400 flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> Activadas en este equipo. Actívalas también en tus otros celulares o computadoras; te llegarán en todos.</p>
          <button onClick={sendTest} data-testid="btn-test-push" className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs py-2 rounded-lg transition-colors">
            Enviar notificación de prueba
          </button>
        </>
      )}
    </div>
  );
};