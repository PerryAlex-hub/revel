import { newTally, type Tally } from "../profile.ts";
import type { State } from "./rules.ts";

const saved = "ludo";

export function savedGame(): State | undefined {
  try {
    const state = JSON.parse(localStorage.getItem(saved) ?? "null");
    return state?.players && state.phase !== "over" ? state : undefined;
  } catch {
    return undefined;
  }
}

export function savedTally(): Tally {
  try {
    return { ...newTally(), ...JSON.parse(localStorage.getItem("ludo-tally") ?? "{}") };
  } catch {
    return newTally();
  }
}

export function save(state: State, tally: Tally) {
  try {
    if (state.phase === "over") localStorage.removeItem(saved);
    else {
      localStorage.setItem(saved, JSON.stringify(state));
      localStorage.setItem("ludo-tally", JSON.stringify(tally));
    }
  } catch {}
}
