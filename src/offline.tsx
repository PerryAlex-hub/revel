"use client";

import { useEffect, useSyncExternalStore } from "react";

const watch = (tell: () => void) => {
  addEventListener("online", tell);
  addEventListener("offline", tell);
  return () => {
    removeEventListener("online", tell);
    removeEventListener("offline", tell);
  };
};

export const useOffline = () => useSyncExternalStore(watch, () => !navigator.onLine, () => false);

export function KeepOffline() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const keep = () => void navigator.serviceWorker.register("/offline.js").catch(() => {});
    if (document.readyState === "complete") keep();
    else addEventListener("load", keep, { once: true });
    return () => removeEventListener("load", keep);
  }, []);
  return null;
}
