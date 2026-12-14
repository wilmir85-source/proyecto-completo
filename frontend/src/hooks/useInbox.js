import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";

const POLL_MS = 15000;
const CACHE_KEY = "mj_inbox_cache";
const SEEN_KEY = "mj_inbox_seen";

const readCache = () => {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || { items: [], no_leidas: 0 }; } catch { return { items: [], no_leidas: 0 }; }
};

const announceNew = (items) => {
  const raw = localStorage.getItem(SEEN_KEY);
  const seen = new Set(raw ? JSON.parse(raw) : []);
  if (raw) {
    items.filter((n) => !n.leida && !seen.has(n.id)).slice(0, 3).reverse()
      .forEach((n) => toast(n.titulo, { description: n.mensaje, duration: 8000 }));
  }
  localStorage.setItem(SEEN_KEY, JSON.stringify(items.map((n) => n.id)));
};

export const useInbox = () => {
  const [items, setItems] = useState(() => readCache().items);
  const [unread, setUnread] = useState(() => readCache().no_leidas);

  const save = (data) => {
    setItems(data.items);
    setUnread(data.no_leidas);
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  };

  const load = useCallback(() => api.get("/notifications/inbox").then(({ data }) => {
    announceNew(data.items);
    save(data);
  }).catch(() => {}), []);

  useEffect(() => {
    load();
    const i = setInterval(load, POLL_MS);
    const onMsg = (e) => { if (e.data?.type === "push-received") load(); };
    window.addEventListener("focus", load);
    navigator.serviceWorker?.addEventListener("message", onMsg);
    return () => {
      clearInterval(i);
      window.removeEventListener("focus", load);
      navigator.serviceWorker?.removeEventListener("message", onMsg);
    };
  }, [load]);

  const markRead = async (id) => {
    const next = items.map((x) => (x.id === id ? { ...x, leida: true } : x));
    save({ items: next, no_leidas: next.filter((x) => !x.leida).length });
    await api.post(`/notifications/inbox/${id}/read`).catch(() => {});
  };

  const markAll = async () => {
    save({ items: items.map((x) => ({ ...x, leida: true })), no_leidas: 0 });
    await api.post("/notifications/inbox/read-all").catch(() => {});
  };

  return { items, unread, markRead, markAll, reload: load };
};
