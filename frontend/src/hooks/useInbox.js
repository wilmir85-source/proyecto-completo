import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

const POLL_MS = 15000;
const cacheKey = (uid) => `mj_inbox_cache_${uid}`;
const seenKey = (uid) => `mj_inbox_seen_${uid}`;

const readCache = (uid) => {
  try { return JSON.parse(localStorage.getItem(cacheKey(uid))) || { items: [], no_leidas: 0 }; } catch { return { items: [], no_leidas: 0 }; }
};

const announceNew = (uid, items) => {
  const raw = localStorage.getItem(seenKey(uid));
  const seen = new Set(raw ? JSON.parse(raw) : []);
  if (raw) {
    items.filter((n) => !n.leida && !seen.has(n.id)).slice(0, 3).reverse()
      .forEach((n) => toast(n.titulo, { description: n.mensaje, duration: 8000 }));
  }
  localStorage.setItem(seenKey(uid), JSON.stringify(items.map((n) => n.id)));
};

export const useInbox = () => {
  const { user } = useAuth();
  const uid = user?.id;
  const [items, setItems] = useState(() => readCache(uid).items);
  const [unread, setUnread] = useState(() => readCache(uid).no_leidas);
  useEffect(() => { const c = readCache(uid); setItems(c.items); setUnread(c.no_leidas); }, [uid]);

  const save = (data) => {
    setItems(data.items);
    setUnread(data.no_leidas);
    if (uid) localStorage.setItem(cacheKey(uid), JSON.stringify(data));
  };

  const load = useCallback(() => uid && api.get("/notifications/inbox").then(({ data }) => {
    announceNew(uid, data.items);
    save(data);
  }).catch(() => {}), [uid]); // eslint-disable-line react-hooks/exhaustive-deps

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
