export type Level = "easy" | "normal" | "sharp";
export type Answer = { dead: number; wounded: number };
export type Guess = Answer & { code: number[] };
export type Player = { name: string; bot?: Level; secret: number[]; guesses: Guess[] };
export type State = { players: Player[]; length: number; turn: number; starter: number; phase: "secret" | "guess" | "over" };

export const isCode = (code: number[], length: number) =>
  code.length === length && new Set(code).size === length && code.every((digit) => Number.isInteger(digit) && digit >= 0 && digit <= 9);

export function answer(secret: number[], guess: number[]): Answer {
  const dead = guess.filter((digit, i) => secret[i] === digit).length;
  return { dead, wounded: guess.filter((digit) => secret.includes(digit)).length - dead };
}

export function randomCode(length: number, random: () => number): number[] {
  const digits = Array.from({ length: 10 }, (_, digit) => digit);
  return Array.from({ length }, () => digits.splice(Math.floor(random() * digits.length), 1)[0]);
}

export function newGame(players: { name: string; bot?: Level }[], length: number, random: () => number, starter = 0): State {
  const seated = players.map(({ name, bot }) => ({ name, bot, secret: bot ? randomCode(length, random) : [], guesses: [] }));
  return { players: seated, length, turn: seated.findIndex(({ bot }) => !bot), starter, phase: "secret" };
}

export function keepSecret(state: State, code: number[], who = state.turn): State {
  if (state.phase !== "secret" || state.players[who].secret.length > 0 || !isCode(code, state.length)) throw new Error("That number can't be used");
  const players = state.players.map((player, i) => (i === who ? { ...player, secret: code } : player));
  const next = players.findIndex(({ secret }) => secret.length === 0);
  return next === -1 ? { ...state, players, turn: state.starter, phase: "guess" } : { ...state, players, turn: next };
}

export function guess(state: State, code: number[]): State {
  if (state.phase !== "guess" || !isCode(code, state.length)) throw new Error("That number can't be guessed");
  const other = 1 - state.turn;
  const result = answer(state.players[other].secret, code);
  const players = state.players.map((player, i) => (i === state.turn ? { ...player, guesses: [...player.guesses, { code, ...result }] } : player));
  return result.dead === state.length ? { ...state, players, phase: "over" } : { ...state, players, turn: other };
}
