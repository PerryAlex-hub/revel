export function savedGame<State extends { players: unknown; phase: string }>(name: string): State | undefined {
  try {
    const state = JSON.parse(localStorage.getItem(name) ?? "null");
    return state?.players && state.phase !== "over" ? state : undefined;
  } catch {
    return undefined;
  }
}

export function save(name: string, state: { phase: string }) {
  try {
    if (state.phase === "over") localStorage.removeItem(name);
    else localStorage.setItem(name, JSON.stringify(state));
  } catch {}
}
