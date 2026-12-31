import { home, isSafe, lastTrack, trackIndex, yard } from "./layout.ts";

export type Rules = { dice: 1 | 2; captureGoesHome: boolean };
export type Player = { name: string; bot: boolean; colours: number[] };
export type State = {
  rules: Rules;
  players: Player[];
  seeds: number[][];
  dice: number[];
  used: boolean[];
  turn: number;
  sixes: number;
  phase: "roll" | "move" | "over";
};
export type Captured = { colour: number; seed: number };
export type Move = { colour: number; seed: number; die: number; from: number; land: number; to: number; captures: Captured[] };

export function newGame(players: Player[], rules: Rules, first = 0): State {
  const playing = new Set(players.flatMap(({ colours }) => colours));
  const seeds = [0, 1, 2, 3].map((colour) => (playing.has(colour) ? [yard, yard, yard, yard] : []));
  return { rules, players, seeds, dice: [], used: [], turn: first, sixes: 0, phase: "roll" };
}

export const homeCount = ({ seeds }: State, player: Player) =>
  player.colours.reduce((sum, colour) => sum + seeds[colour].filter((position) => position === home).length, 0);

function landing(position: number, value: number): number | undefined {
  if (position === home) return undefined;
  if (position === yard) return value === 6 ? 0 : undefined;
  return position + value <= home ? position + value : undefined;
}

export function legalMoves(state: State): Move[] {
  if (state.phase !== "move") return [];
  const mine = state.players[state.turn].colours;
  return state.dice.flatMap((value, die) => {
    if (state.used[die]) return [];
    return mine.flatMap((colour) =>
      state.seeds[colour].flatMap((from, seed) => {
        const land = landing(from, value);
        if (land === undefined) return [];
        const captures = capturesAt(state, mine, colour, land);
        const to = captures.length > 0 && state.rules.captureGoesHome ? home : land;
        return [{ colour, seed, die, from, land, to, captures }];
      }),
    );
  });
}

function capturesAt({ seeds }: State, mine: number[], colour: number, land: number): Captured[] {
  if (land > lastTrack) return [];
  const index = trackIndex(colour, land);
  if (isSafe(index)) return [];
  return seeds.flatMap((positions, other) =>
    mine.includes(other)
      ? []
      : positions.flatMap((position, seed) =>
          position >= 0 && position <= lastTrack && trackIndex(other, position) === index ? [{ colour: other, seed }] : [],
        ),
  );
}

function endTurn(state: State): State {
  const again = state.dice.every((value) => value === 6) && state.sixes < 3;
  return {
    ...state,
    phase: "roll",
    turn: again ? state.turn : (state.turn + 1) % state.players.length,
    sixes: again ? state.sixes : 0,
  };
}

export function roll(state: State, dice: number[]): State {
  if (state.phase !== "roll") throw new Error("It isn't time to roll.");
  const sixes = dice.every((value) => value === 6) ? state.sixes + 1 : 0;
  const next: State = { ...state, dice, used: dice.map(() => false), sixes, phase: "move" };
  return sixes === 3 || legalMoves(next).length === 0 ? endTurn(next) : next;
}

export function play(state: State, move: Move): State {
  const known = legalMoves(state).find(({ colour, seed, die }) => colour === move.colour && seed === move.seed && die === move.die);
  if (!known) throw new Error("That move isn't allowed.");
  const seeds = state.seeds.map((positions) => [...positions]);
  seeds[known.colour][known.seed] = known.to;
  for (const { colour, seed } of known.captures) seeds[colour][seed] = yard;
  const next: State = { ...state, seeds, used: state.used.map((used, die) => used || die === known.die) };
  const player = next.players[next.turn];
  if (homeCount(next, player) === player.colours.length * 4) return { ...next, phase: "over" };
  return legalMoves(next).length === 0 ? endTurn(next) : next;
}
