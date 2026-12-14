import { api } from "@/lib/api";

const toBytes = (b64) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = window.atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

const toB64 = (buf) => window.btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

// ask=true solo desde un toque del usuario (iOS exige el gesto para pedir permiso)
export const syncPush = async (ask = false) => {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission !== "granted") {
    if (!ask) return "ready";
    if ((await Notification.requestPermission()) !== "granted") return "denied";
  }
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const { data } = await api.get("/notifications/vapid-public-key");
  let sub = await reg.pushManager.getSubscription();
  const current = sub?.options?.applicationServerKey;
  if (sub && (!current || toB64(current) !== data.key)) {
    await sub.unsubscribe();
    sub = null;
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(data.key) });
  await api.post("/notifications/subscribe", sub.toJSON());
  return "subscribed";
};
