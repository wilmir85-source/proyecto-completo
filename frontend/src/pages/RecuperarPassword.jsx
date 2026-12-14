import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";

const inputCls = "bg-zinc-950 border-zinc-800 h-11";
const labelCls = "text-xs uppercase tracking-widest text-zinc-400 mb-2 block";

export default function RecuperarPassword() {
  const nav = useNavigate();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  const run = async (fn) => {
    setLoading(true);
    try { await fn(); } catch (err) {
      toast.error(err.response?.data?.detail || "Ocurrió un error, intenta de nuevo");
    } finally { setLoading(false); }
  };

  const sendCode = (e) => {
    e.preventDefault();
    run(async () => {
      await api.post("/auth/forgot-password", { email });
      toast.success("Si el correo está registrado, te llegará un código");
      setStep(2);
    });
  };

  const reset = (e) => {
    e.preventDefault();
    if (password !== confirm) return toast.error("Las contraseñas no coinciden");
    run(async () => {
      await api.post("/auth/reset-password", { email, code, password });
      toast.success("Contraseña actualizada. Ya puedes ingresar");
      nav("/login");
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute top-20 left-20 w-96 h-96 bg-amber-600/10 rounded-full blur-3xl" />
      <div className="relative w-full max-w-md">
        <div className="mb-10 flex flex-col items-center text-center">
          <img src="/logo.svg" alt="Mundo de Joyas" className="w-20 h-20 object-contain" />
          <div className="font-display text-3xl text-gold-gradient mt-3">Mundo de Joyas</div>
        </div>
        <div className="card-glass rounded-2xl p-8 relative grain">
          <h1 className="font-display text-3xl font-light mb-2">Recuperar contraseña</h1>
          <p className="text-sm text-zinc-400 mb-8">
            {step === 1 ? "Escribe tu correo y te enviaremos un código de 6 dígitos" : `Revisa ${email} y escribe el código`}
          </p>
          {step === 1 ? (
            <form onSubmit={sendCode} className="space-y-4" data-testid="forgot-form">
              <div>
                <label className={labelCls}>Email</label>
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                  className={inputCls} placeholder="tu@joyeria.com" data-testid="forgot-email" />
              </div>
              <Button type="submit" disabled={loading} data-testid="forgot-submit"
                className="w-full h-11 bg-amber-600 hover:bg-[#c5a572] text-black font-medium rounded-xl">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Enviar código"}
              </Button>
            </form>
          ) : (
            <form onSubmit={reset} className="space-y-4" data-testid="reset-form">
              <div>
                <label className={labelCls}>Código</label>
                <Input required inputMode="numeric" maxLength={6} value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  className={`${inputCls} tracking-[0.5em] text-center text-lg`} placeholder="000000" data-testid="reset-code" />
              </div>
              <div>
                <label className={labelCls}>Nueva contraseña</label>
                <Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)}
                  className={inputCls} placeholder="Mínimo 6 caracteres" data-testid="reset-password" />
              </div>
              <div>
                <label className={labelCls}>Confirmar contraseña</label>
                <Input type="password" required minLength={6} value={confirm} onChange={(e) => setConfirm(e.target.value)}
                  className={inputCls} placeholder="••••••••" data-testid="reset-confirm" />
              </div>
              <Button type="submit" disabled={loading} data-testid="reset-submit"
                className="w-full h-11 bg-amber-600 hover:bg-[#c5a572] text-black font-medium rounded-xl">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Guardar contraseña"}
              </Button>
              <button type="button" onClick={() => sendCode({ preventDefault() {} })} disabled={loading}
                className="w-full text-sm text-[#c5a572] hover:text-amber-400" data-testid="reset-resend">
                Reenviar código
              </button>
            </form>
          )}
          <Link to="/login" className="mt-6 flex items-center justify-center gap-2 text-sm text-zinc-400 hover:text-[#c5a572]" data-testid="back-to-login">
            <ArrowLeft className="w-4 h-4" /> Volver a ingresar
          </Link>
        </div>
      </div>
    </div>
  );
}
