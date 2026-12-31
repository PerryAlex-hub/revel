"use client";

import { useSyncExternalStore } from "react";
import { levelOf, loadProfile } from "../profile.ts";
import styles from "./home.module.css";

const never = () => () => {};

export function Level() {
  const level = useSyncExternalStore(never, () => (loadProfile().played > 0 ? levelOf(loadProfile().points) : 0), () => 0);
  return level > 0 && <span className={styles.level}>Level {level}</span>;
}

export function Continue({ save }: { save: string }) {
  const saved = useSyncExternalStore(never, () => {
    try {
      return localStorage.getItem(save) !== null;
    } catch {
      return false;
    }
  }, () => false);
  return saved && <p className={styles.saved}>You have a game to finish</p>;
}
