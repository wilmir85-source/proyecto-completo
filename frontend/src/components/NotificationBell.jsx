import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Check, CheckCheck } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useInbox } from "@/hooks/useInbox";

const ICONS = { creado: "🆕", avance: "📌", pausa: "⏸️", reanudado: "▶️", regreso: "🔄", entregado: "✅", cancelado: "🗑️", requisicion: "📦", recordatorio: "⏸️", reporte: "📊", solicitud: "📝", importacion: "📦", atrasado: "⚠️" };

const timeAgo = (iso) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "ahora mismo";
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} ${h === 1 ? "hora" : "horas"}`;
  if (h < 48) return "ayer";
  return new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short" });
};

const dayGroup = (iso) => {
  const d = new Date(iso);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.floor((today - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  return diff <= 0 ? "Hoy" : diff === 1 ? "Ayer" : diff < 7 ? "Esta semana" : "Anteriores";
};

const groupItems = (items) => items.reduce((acc, n) => {
  const g = dayGroup(n.created_at);
  const last = acc[acc.length - 1];
  if (last?.label === g) last.items.push(n); else acc.push({ label: g, items: [n] });
  return acc;
}, []);

const fullDate = (iso) => new Date(iso).toLocaleString("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const folioOf = (n) => (n.mensaje.match(/MJ-\d+/) || [])[0];

const InboxItem = ({ n, onOpen, onRead }) => (
  <div className={`flex gap-3 p-3.5 rounded-xl min-h-[64px] transition-colors ${n.leida ? "hover:bg-white/5" : "bg-[#c5a572]/10 hover:bg-[#c5a572]/15"}`} data-testid={`inbox-item-${n.id}`}>
    <button onClick={() => onOpen(n)} className="flex-1 min-w-0 flex gap-3 text-left" data-testid={`inbox-open-${n.id}`}>
      <span className="mt-0.5 shrink-0 w-10 h-10 rounded-full bg-[#c5a572]/15 border border-[#c5a572]/30 flex items-center justify-center text-lg" aria-hidden="true">
        {ICONS[n.tipo] || "🔔"}
      </span>
      <span className="flex-1 min-w-0">
        <span className={`block text-sm leading-snug ${n.leida ? "text-zinc-300" : "text-white font-semibold"}`}>
          {folioOf(n) && <span className="font-mono text-[#c5a572] mr-1.5">{folioOf(n)}</span>}{n.titulo}
        </span>
        <span className={`block text-sm text-zinc-400 mt-0.5 whitespace-pre-line ${n.tipo === "reporte" ? "" : "line-clamp-3"}`}>{ICONS[n.tipo] && n.mensaje.startsWith(ICONS[n.tipo]) ? n.mensaje.slice(ICONS[n.tipo].length).trim() : n.mensaje}</span>
        <span className="block text-xs text-zinc-400 mt-1">{fullDate(n.created_at)} · {timeAgo(n.created_at)}</span>
      </span>
    </button>
    {!n.leida && (
      <button onClick={() => onRead(n.id)} title="Marcar como leída" aria-label="Marcar como leída" data-testid={`inbox-read-${n.id}`}
        className="shrink-0 self-start w-9 h-9 rounded-full flex items-center justify-center text-[#c5a572] hover:bg-[#c5a572]/15 transition-colors">
        <Check className="w-4 h-4" />
      </button>
    )}
  </div>
);

export const NotificationBell = () => {
  const [open, setOpen] = useState(false);
  const { items, unread, markRead, markAll } = useInbox();
  const nav = useNavigate();

  const openItem = (n) => {
    if (!n.leida) markRead(n.id);
    setOpen(false);
    nav(n.url);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button data-testid="notification-bell" aria-label={`Avisos${unread ? `, ${unread} sin leer` : ""}`}
          className="relative w-12 h-12 rounded-full flex items-center justify-center text-zinc-200 bg-white/5 border border-white/10 hover:border-[#c5a572]/50 hover:text-[#c5a572] transition-colors">
          <Bell className="w-5 h-5" />
          {unread > 0 && (
            <span data-testid="notification-badge" className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1.5 rounded-full bg-red-500 text-white text-xs font-bold flex items-center justify-center ring-2 ring-[#09090b]">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={10} className="w-[min(92vw,420px)] p-0 bg-zinc-950/95 backdrop-blur-xl border-white/10 rounded-2xl shadow-2xl" data-testid="notification-panel">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10">
          <div>
            <div className="font-display text-lg text-white">Avisos</div>
            <div className="text-xs text-zinc-400">{unread ? `${unread} sin leer` : "Estás al día"}</div>
          </div>
          {unread > 0 && (
            <button onClick={markAll} data-testid="notification-read-all" className="min-h-[44px] px-3 rounded-xl text-sm text-[#c5a572] hover:bg-[#c5a572]/10 flex items-center gap-2">
              <CheckCheck className="w-4 h-4" /> Marcar todas como leídas
            </button>
          )}
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {items.length === 0 && (
            <div className="py-12 px-6 text-center text-zinc-400 text-sm" data-testid="notification-empty">
              <Bell className="w-8 h-8 mx-auto mb-3 text-zinc-600" /> No tienes avisos por ahora.
            </div>
          )}
          {groupItems(items).map((g) => (
            <div key={g.label} className="mb-2" data-testid={`notification-group-${g.label}`}>
              <div className="px-3 pt-2 pb-1 text-xs uppercase tracking-widest text-zinc-400">{g.label}</div>
              <div className="space-y-1.5">{g.items.map((n) => <InboxItem key={n.id} n={n} onOpen={openItem} onRead={markRead} />)}</div>
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
};
