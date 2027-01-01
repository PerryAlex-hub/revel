"use client";

import { winsOf } from "../play/match.ts";
import { createScreen, type PlayingProps } from "../play/screen.tsx";
import { Choice, outOf, People } from "../ui/parts.tsx";
import type { Game } from "./game.ts";
import type { Action, Event, Options } from "./online.ts";
import { houses, newGame, side, type State, steps, undone, winner } from "./rules.ts";

const demo: State = { players: [{ name: "You", bot: false }, { name: "Zainab", bot: true }], thief: 0, path: [4, 5, 6, 10], searches: [{ house: 13, far: 3 }, { house: 9, far: 2 }, { house: 5, far: 2, ago: 2 }], nights: [undone, undone], most: 9, turn: 0, phase: "move" };
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function Playing({ view: { state, busy, said, covered }, game }: PlayingProps<State, Game>) {
  const { players, thief, searches, nights, most, turn, phase, path } = state;
  const over = phase === "over";
  const player = players[turn];
  const you = player.name === "You";
  const last = searches.at(-1);
  const prompt = () => {
    if (busy && said) return said;
    if (player.bot) return phase === "move" ? `${player.name} is sneaking somewhere` : `${player.name} is looking for you`;
    if (busy) return "";
    if (covered) return `Pass the screen to ${player.name}, the ${phase === "move" ? "thief" : "police"}`;
    const text = phase === "search" ? "Tap a house to search" : path.length === 0 ? "You're the thief. Pick a house to hide in" : "Move one house, or tap your own to stay";
    return you ? text : `${player.name}: ${text}`;
  };
  const clue = last && `${last.ago === undefined ? "No footprints" : last.ago === 1 ? "Footprints from last night" : `Footprints from ${last.ago} nights ago`}, and the thief was ${plural(last.far, "street")} away`;
  const open = phase === "move" ? steps(path) : Array.from({ length: houses }, (_, i) => i);
  return (
    <>
      <People turn={over ? undefined : turn} seats={players.map(({ name }, i) => ({ name: `${name}${!over && i === thief ? " (thief)" : ""}`, score: nights[i] === undone ? "" : String(nights[i]), about: nights[i] === undone ? "" : "nights free", done: (i === thief && !over ? searches.length : Math.max(0, nights[i])) / most, won: outOf(winsOf(state)[i], state.target) }))} />
      {!over && (
        <div className="actions">
          <p className="night">Night {Math.min(most, phase === "move" ? path.length + 1 : path.length)} of {most}</p>
          <p className="said" role="status">{prompt()}</p>
          {!busy && clue && !covered && <p className="clue">{clue}</p>}
          {covered && !busy && <button className="main ready" type="button" onClick={() => game?.peek()}>I&apos;m {player.name}</button>}
          <div className="moves">
            {!busy && !covered && open.map((house) => <button key={house} type="button" onClick={() => game?.act({ kind: "go", house })}>Row {Math.floor(house / side) + 1}, house {(house % side) + 1}</button>)}
          </div>
        </div>
      )}
    </>
  );
}

export const PoliceAndThief = createScreen<State, Action, Event, Options, Game>({
  id: "police-and-thief",
  line: "One sneaks from house to house. One hunts.",
  label: "A small town at night",
  pieces: "Pieces",
  layout: "town",
  seats: [2],
  rounds: true,
  options: { most: 9 },
  demo,
  help: (
    <>
      <p>The thief hides in a house, then each night moves to the next house, or stays. Only the thief can see where.</p>
      <p>Each night the police search one house. If it&apos;s empty, they get two clues: how many streets away the thief is, and whether the thief left footprints there.</p>
      <p>Streets are counted up, down and across, never on a slant. When the thief is caught or the nights run out, you swap. Whoever stayed free for more nights wins.</p>
    </>
  ),
  load: () => import("./game.ts").then(({ Game }) => Game),
  begin: (people, options, first, last) => newGame(people, last?.most ?? options.most, first),
  Fields: ({ options, change }) => <Choice name="most" label="Nights" options={[[6, "6, quick"], [9, "9, classic"]]} value={options.most} change={(most) => change({ most })} />,
  Playing,
  result(state) {
    const best = winner(state);
    const note = state.players.map(({ name }, i) => `${name}: ${plural(state.nights[i], "night")}`).join(". ");
    if (best === undefined) return { title: "It's a draw", note: `${note}.` };
    const { name } = state.players[best];
    return { title: name === "You" ? "You won!" : `${name} won`, note: `Nights free. ${note}.` };
  },
});
