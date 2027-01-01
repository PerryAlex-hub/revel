import { unfinished } from "./match.ts";

type Kept = Parameters<typeof unfinished>[0];

export function savedGame<State extends Kept>(name: string): State | undefined {
  try {
    const state = JSON.parse(localStorage.getItem(name) ?? "null");
    return state?.players && unfinished(state) ? state : undefined;
  } catch {
    return undefined;
  }
}

export function save(name: string, state: Kept) {
  try {
    if (unfinished(state)) localStorage.setItem(name, JSON.stringify(state));
    else localStorage.removeItem(name);
  } catch {}
}
