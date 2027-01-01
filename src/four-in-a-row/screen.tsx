"use client";

import { winsOf } from "../play/match.ts";
import { createScreen, type PlayingProps } from "../play/screen.tsx";
import { Choice, outOf, People } from "../ui/parts.tsx";
import type { Game } from "./game.ts";
import type { Action, Event } from "./online.ts";
import { columns, landing, type Level, newGame, type State, winner } from "./rules.ts";
import { colours } from "../palette.ts";

const paints = [colours[0].hex, colours[2].hex];
const demo: State = { ...newGame([{ name: "", bot: true }, { name: "", bot: true }]), cells: [-1, 1, 0, 0, 1, 0, -1, -1, 0, 1, 1, 0, 1, -1, -1, -1, 0, 0, 1, -1, -1, -1, -1, 1, 0, -1, -1, -1, -1, -1, -1, 1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1] };

function Playing({ view: { state, busy }, game }: PlayingProps<State, Game>) {
  const { players, turn, phase, cells } = state;
  const over = phase === "over";
  const player = players[turn];
  return (
    <>
      <People turn={over ? undefined : turn} seats={players.map(({ name }, i) => ({ name, score: outOf(winsOf(state)[i], state.target), about: `${winsOf(state)[i]} rounds won`, done: 0, dots: [paints[i]] }))} />
      <div className="actions">
        <p className="said" role="status">
          {over ? "" : player.bot ? `${player.name} is thinking` : busy ? "" : `${player.name === "You" ? "Your turn" : `${player.name}'s turn`}. Tap a column`}
        </p>
        <div className="moves">
          {!busy && Array.from({ length: columns }, (_, column) => landing(cells, column) !== undefined && (
            <button key={column} type="button" onClick={() => game?.act({ kind: "drop", column })}>Column {column + 1}</button>
          ))}
        </div>
      </div>
      <p className="unseen">{Array.from({ length: 6 }, (_, row) => `Row ${row + 1}: ${cells.slice(row * columns, (row + 1) * columns).map((owner) => players[owner]?.name ?? "empty").join(", ")}. `)}</p>
    </>
  );
}

export const FourInARow = createScreen<State, Action, Event, { level: Level }, Game>({
  id: "four-in-a-row",
  line: "Drop your discs and line up four.",
  label: "Four in a row board",
  pieces: "Discs",
  layout: "low",
  seats: [2],
  rounds: true,
  options: { level: "normal" },
  demo,
  help: (
    <>
      <p>Take turns to drop a disc into a column. It falls to the lowest empty space.</p>
      <p>The first to get four of their own in a row wins: across, up and down, or on a slant.</p>
    </>
  ),
  load: () => import("./game.ts").then(({ Game }) => Game),
  begin: (people, { level }, first, last) => newGame(people, last ? 1 - last.starter : first, last?.level ?? level),
  Fields: ({ options, change, against }) => against === "computer" && <Choice name="level" label="Computer's skill" options={[["easy", "Easy"], ["normal", "Normal"], ["sharp", "Sharp"]]} value={options.level} change={(level) => change({ level })} />,
  Playing,
  result(state) {
    const best = winner(state);
    if (best === undefined) return { title: "It's a draw", note: "The board is full and nobody made four." };
    const { name } = state.players[best];
    return { title: name === "You" ? "You won!" : `${name} won`, note: "Four in a row." };
  },
});
