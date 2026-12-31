"use client";

import { colours } from "../palette.ts";
import { createScreen, type PlayingProps } from "../play/screen.tsx";
import { People } from "../ui/parts.tsx";
import type { Game } from "./game.ts";
import { last } from "./layout.ts";
import type { Action, Options } from "./online.ts";
import { newGame, type State, type Turn } from "./rules.ts";

const dots = [colours[3], colours[0], colours[1], colours[2]];
const demo: State = { ...newGame([0, 1, 2, 3].map((i) => ({ name: String(i), bot: true })), true), places: [73, 41, 62, 14] };

function Playing({ view: { state, busy, said }, game }: PlayingProps<State, Game>) {
  const { players, places, turn, phase } = state;
  const over = phase === "over";
  const player = players[turn];
  const prompt = said || (player.bot ? `${player.name} is rolling` : `${player.name === "You" ? "Your turn" : `${player.name}'s turn`} to roll`);
  return (
    <>
      <People turn={over ? undefined : turn} seats={players.map(({ name }, i) => ({ name, score: String(places[i]), about: "square", done: places[i] / last, dots: [dots[i].hex] }))} />
      <div className="actions">
        <p className="said" role="status">{over ? "" : prompt}</p>
        {!over && <button className={busy ? "main" : "main ready"} type="button" disabled={busy} onClick={() => game?.act({ kind: "roll" })}>Roll</button>}
      </div>
    </>
  );
}

export const SnakesAndLadders = createScreen<State, Action, Turn, Options, Game>({
  id: "snakes-and-ladders",
  line: "First to 100 wins. Mind the snakes.",
  label: "Snakes and ladders board",
  pieces: "Pieces",
  seats: [2, 3, 4],
  options: { exact: true },
  demo,
  help: (
    <>
      <p>Roll the die and move that many squares. Stop at the foot of a ladder and you climb it. Stop on a snake&apos;s head and you slide down to its tail.</p>
      <p>A 6 gives you another roll, up to three in a row.</p>
    </>
  ),
  load: () => import("./game.ts").then(({ Game }) => Game),
  begin: (people, { exact }, first, before) => newGame(people, before?.exact ?? exact, first),
  Fields: ({ options, change }) => (
    <label className="switch">
      <input type="checkbox" role="switch" checked={options.exact} onChange={(event) => change({ exact: event.target.checked })} />
      <span>Land exactly on 100, or bounce back</span>
    </label>
  ),
  Playing,
  result({ players, turn }) {
    const { name } = players[turn];
    return { title: name === "You" ? "You won!" : `${name} won`, note: `${name} got to 100 first.` };
  },
});
