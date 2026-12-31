import { home, isSafe, lastTrack, lap, trackIndex, yard } from "./layout.ts";
import { legalMoves, type Move, type State } from "./rules.ts";

function danger(state: State, colour: number, position: number): number {
  if (position < 0 || position > lastTrack) return 0;
  const index = trackIndex(colour, position);
  if (isSafe(index)) return 0;
  const mine = state.players[state.turn].colours;
  let threats = 0;
  state.seeds.forEach((positions, other) => {
    if (mine.includes(other)) return;
    for (const from of positions) {
      if (from < 0 || from > lastTrack) continue;
      const gap = (index - trackIndex(other, from) + lap) % lap;
      if (gap > 0 && gap <= 6 && from + gap <= lastTrack) threats += 1;
    }
  });
  return threats * (8 + position);
}

function score(state: State, { colour, from, to, land, captures }: Move): number {
  const taken = captures.reduce((sum, seed) => sum + 25 + state.seeds[seed.colour][seed.seed], 0);
  return (
    taken * 1.5 +
    (to === home ? 40 : 0) +
    (from === yard ? 35 : 0) +
    (land > lastTrack && from <= lastTrack ? 18 : 0) +
    (danger(state, colour, from) - danger(state, colour, to)) * 0.7 +
    Math.max(from, 0) * 0.1
  );
}

export function chooseMove(state: State): Move {
  const moves = legalMoves(state);
  return moves.reduce((best, move) => (score(state, move) > score(state, best) ? move : best));
}
