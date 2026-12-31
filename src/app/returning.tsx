"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { levelOf, loadProfile } from "../profile.ts";
import styles from "./home.module.css";

const never = () => () => {};

export function Level() {
  const level = useSyncExternalStore(never, () => (loadProfile().played > 0 ? levelOf(loadProfile().points) : 0), () => 0);
  return level > 0 && <span className={styles.level}>Level {level}</span>;
}

export function OfflineNote() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (self.isSecureContext && self.origin !== "null") void navigator.serviceWorker?.ready.then(() => setReady(true));
  }, []);
  return ready && <p>Saved on this device, so you can play the computer without internet.</p>;
}
