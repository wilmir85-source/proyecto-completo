import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

const CHECK_MS = 5 * 60 * 1000;
const loadedMain = () => document.querySelector('script[src*="/static/js/main."]')?.getAttribute("src");

export const UpdateBanner = () => {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const current = loadedMain();
    if (!current) return undefined;
    const check = () => fetch(`/asset-manifest.json?t=${Date.now()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => { const latest = m?.files?.["main.js"]; if (latest && latest !== current) setShow(true); })
      .catch(() => {});
    const onVisible = () => document.visibilityState === "visible" && check();
    const i = setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", onVisible);
    check();
    return () => { clearInterval(i); document.removeEventListener("visibilitychange", onVisible); };
  }, []);

  if (!show) return null;
  return (
    <button onClick={() => window.location.reload()} data-testid="update-banner"
      className="fixed z-[200] left-1/2 -translate-x-1/2 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] lg:bottom-auto lg:top-5 flex items-center gap-2 min-h-[48px] px-5 rounded-full bg-[#c5a572] text-black text-sm font-semibold shadow-2xl shadow-black/40 hover:bg-[#d8b98a] transition-colors animate-in fade-in slide-in-from-bottom-4">
      <RefreshCw className="w-4 h-4" /> Hay una versión nueva, toca para actualizar
    </button>
  );
};
