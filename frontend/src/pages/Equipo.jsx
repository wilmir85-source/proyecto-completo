import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useUsers } from "@/hooks/useUsers";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { DEPARTMENTS, ROLE_LABELS, apiError } from "@/lib/stages";
import { SimpleSelect } from "@/components/Selects";
import { Avatar } from "@/components/Badges";
import { Check, ChevronsUpDown, KeyRound, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const ROLE_OPTS = Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }));

// Componente interno para seleccionar múltiples departamentos
const DeptMultiSelect = ({ value, onChange, testid }) => {
  const [open, setOpen] = useState(false);
  
  // Convertimos el valor a array (por si el usuario tenía un solo departamento en la DB)
  const selected = Array.isArray(value) ? value : (value ? [value] : []);

  const toggle = (dept) => {
    if (selected.includes(dept)) {
      onChange(selected.filter((d) => d !== dept));
    } else {
      onChange([...selected, dept]);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        data-testid={testid}
        className="w-full h-12 px-4 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-left flex items-center justify-between text-zinc-300 hover:border-zinc-700 transition-colors"
      >
        <span className="truncate pr-2">
          {selected.length > 0 ? selected.join(", ") : "Sin departamento"}
        </span>
        <ChevronsUpDown className="w-4 h-4 text-zinc-400 shrink-0" />
      </button>

      {open && (
        <>
          {/* Fondo oscuro invisible para cerrar al tocar afuera */}
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          
          <div className="absolute z-50 top-12 left-0 w-full bg-zinc-950 border border-zinc-800 rounded-lg shadow-2xl max-h-60 overflow-y-auto p-1.5">
            {DEPARTMENTS.map((d) => (
              <div
                key={d}
                onClick={() => toggle(d)}
                className="flex items-center gap-3 px-3 min-h-[48px] hover:bg-zinc-900 rounded-md cursor-pointer text-sm text-zinc-300 transition-colors"
              >
                <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${selected.includes(d) ? 'bg-[#c5a572] border-[#c5a572]' : 'border-zinc-600'}`}>
                  {selected.includes(d) && <Check className="w-3 h-3 text-black" strokeWidth={3} />}
                </div>
                {d}
              </div>
            ))}
            <div className="p-1.5 border-t border-zinc-800/50 mt-1">
              <button onClick={() => setOpen(false)} className="w-full min-h-[44px] text-sm bg-zinc-900 hover:bg-zinc-800 rounded-md font-medium text-zinc-300">
                Listo
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default function Equipo() {
  const { user: me } = useAuth();
  const { users, reload } = useUsers();
  const [resetModal, setResetModal] = useState(null); // { name, tempPassword }
  const [resetting, setResetting] = useState(null);

  const update = async (id, body) => {
    try {
      await api.patch(`/users/${id}`, body);
      toast.success("Usuario actualizado");
      reload();
    } catch (e) { toast.error(apiError(e)); }
  };

  const resetPassword = async (u) => {
    if (!window.confirm(`¿Resetear la contraseña de ${u.name}? Se generará una contraseña temporal.`)) return;
    setResetting(u.id);
    try {
      const { data } = await api.post(`/users/${u.id}/reset-password`);
      setResetModal({ name: u.name, tempPassword: data.temp_password });
    } catch (e) {
      toast.error(apiError(e, "Error al resetear contraseña"));
    }
    setResetting(null);
  };

  return (
    <div className="p-5 md:p-12 max-w-5xl">
      <header className="mb-8">
        <div className="text-xs uppercase tracking-[0.3em] text-zinc-400 mb-3">Administración</div>
        <h1 className="font-display text-4xl font-light">Mi equipo</h1>
        <p className="text-base text-zinc-300 mt-2">Cada persona crea su cuenta desde la página de registro. Aquí eliges qué puede hacer y en qué área trabaja.</p>
      </header>

      {/* Modal contraseña temporal */}
      <Dialog open={!!resetModal} onOpenChange={(o) => !o && setResetModal(null)}>
        <DialogContent className="z-[110] w-[calc(100vw-1.5rem)] max-w-sm bg-zinc-950 border-zinc-800 rounded-2xl" data-testid="reset-password-modal">
          <DialogHeader><DialogTitle className="font-display text-2xl">Contraseña temporal</DialogTitle></DialogHeader>
          <p className="text-sm text-zinc-300">Dale esta contraseña a <b>{resetModal?.name}</b>. Deben cambiarla después de ingresar.</p>
          <div className="font-mono text-2xl tracking-widest text-center bg-zinc-900 border border-zinc-700 rounded-xl py-4 select-all text-amber-400" data-testid="temp-password-display">
            {resetModal?.tempPassword}
          </div>
          <button onClick={() => { navigator.clipboard?.writeText(resetModal?.tempPassword); toast.success("Contraseña copiada"); }}
            className="w-full min-h-[44px] rounded-xl bg-amber-600 hover:bg-amber-500 text-black font-semibold transition-colors" data-testid="btn-copy-temp-password">
            Copiar contraseña
          </button>
          <button onClick={() => setResetModal(null)} className="w-full min-h-[44px] text-sm text-zinc-400">Listo</button>
        </DialogContent>
      </Dialog>

      <div className="overflow-x-auto touch-pan-x touch-pan-y scrollbar-thin scrollbar-visible pb-3 -mx-1 px-1" data-testid="team-scroll">
      <div className="space-y-4 md:min-w-[920px]" data-testid="team-list">
        {users.map((u) => (
          <div key={u.id} className={`card-glass rounded-2xl p-5 md:p-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-center ${u.activo === false ? "opacity-50" : ""}`} data-testid={`team-${u.id}`}>
            
            {/* Nombre y Correo */}
            <div className="md:col-span-3 flex items-center gap-3 min-w-0">
              <Avatar name={u.name} className="w-9 h-9 text-xs" />
              <div className="min-w-0">
                <div className="truncate">{u.name}</div>
                <div className="text-xs text-zinc-400 truncate">{u.email}{u.telefono ? ` · ${u.telefono}` : ""}</div>
              </div>
            </div>

            {/* Selector de Rol */}
            <div className="md:col-span-2">
              <SimpleSelect value={u.role} onChange={(v) => update(u.id, { role: v })} options={ROLE_OPTS} testid={`team-role-${u.id}`} />
            </div>

            {/* Selector Múltiple de Departamentos */}
            <div className="md:col-span-4">
              <DeptMultiSelect 
                value={u.departamento} 
                onChange={(newDeptos) => update(u.id, { departamento: newDeptos })} 
                testid={`team-dept-${u.id}`} 
              />
            </div>

            {/* Reset Password + Switch Activo */}
            <div className="md:col-span-3 flex items-center gap-3 justify-end">
              <button onClick={() => resetPassword(u)} disabled={resetting === u.id} data-testid={`btn-reset-pwd-${u.id}`}
                className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-amber-400 border border-zinc-800 hover:border-amber-500/50 rounded-lg px-3 h-9 transition-colors disabled:opacity-40">
                <KeyRound className="w-3.5 h-3.5" /> Resetear contraseña
              </button>
              <div className="flex items-center gap-2 text-xs text-zinc-400 whitespace-nowrap">
                Activo
                <Switch checked={u.activo !== false} disabled={u.id === me?.id} onCheckedChange={(v) => update(u.id, { activo: v })} data-testid={`team-active-${u.id}`} />
              </div>
            </div>
          </div>
        ))}
      </div>
      </div>
    </div>
  );
}