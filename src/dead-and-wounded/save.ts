import { scored, type State } from "./rules.ts";

const saved = "dead-and-wounded";

export function savedGame(): State | undefined {
  try {
    const state = JSON.parse(localStorage.getItem(saved) ?? "null");
    return state?.players && state.phase !== "over" ? scored(state) : undefined;
  } catch {
    return undefined;
  }
}

export function save(state: State) {
  try {
    if (state.phase === "over") localStorage.removeItem(saved);
    else localStorage.setItem(saved, JSON.stringify(state));
  } catch {}
}
