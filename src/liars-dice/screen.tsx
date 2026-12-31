"use client";

import { useState } from "react";
import { colours } from "../palette.ts";
import { createScreen, type PlayingProps } from "../play/screen.tsx";
import { Choice, People } from "../ui/parts.tsx";
import type { Game } from "./game.ts";
import type { Action, Event, Options } from "./online.ts";
import { secure } from "../play/loop.ts";
import { canBid, lowest, newGame, type State, total } from "./rules.ts";

const dots = [colours[3], colours[0], colours[1], colours[2]];
const demo: State = {
  players: [0, 1, 2, 3].map((i) => ({ name: String(i), bot: true })),
  dice: [[1, 3, 4, 4, 6], [0, 0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0, 0]],
  bid: { by: 1, count: 4, face: 4 },
  wild: true,
  each: 5,
  turn: 0,
  phase: "bid",
};
const pips: Record<number, string> = { 1: "12 12", 2: "7 7 17 17", 3: "7 7 12 12 17 17", 4: "7 7 17 7 7 17 17 17", 5: "7 7 17 7 12 12 7 17 17 17", 6: "7 6 17 6 7 12 17 12 7 18 17 18" };

function Face({ value }: { value: number }) {
  const at = pips[value].split(" ").map(Number);
  return <svg viewBox="0 0 24 24" aria-hidden="true">{Array.from({ length: value }, (_, i) => <circle key={i} cx={at[i * 2]} cy={at[i * 2 + 1]} r="2.3" />)}</svg>;
}

function Bidding({ state, busy, game }: { state: State; busy: boolean; game?: Game }) {
  const { bid } = state;
  const all = total(state);
  const least = lowest(state);
  const [face, setFace] = useState(bid?.face ?? 4);
  const [wanted, setWanted] = useState(bid ? bid.count : 1);
  const floorFor = (value: number) => (!bid ? 1 : value > bid.face ? bid.count : bid.count + 1);
  const low = floorFor(face);
  const count = Math.min(all, Math.max(low, wanted));
  const choices = Array.from({ length: 7 - least }, (_, i) => i + least);
  return (
    <>
      <div className="faces" role="group" aria-label="Which number">
        {choices.map((value) => (
          <button key={value} type="button" aria-label={String(value)} aria-pressed={value === face} disabled={busy || !canBid(state, Math.max(floorFor(value), 1), value)} onClick={() => setFace(value)}>
            <Face value={value} />
          </button>
        ))}
      </div>
      <div className="row bidding">
        <button type="button" aria-label="One fewer" disabled={busy || count <= low} onClick={() => setWanted(count - 1)}>−</button>
        <output aria-label="How many">{count}</output>
        <button type="button" aria-label="One more" disabled={busy || count >= all} onClick={() => setWanted(count + 1)}>+</button>
        <button className="main" type="button" disabled={busy || !canBid(state, count, face)} onClick={() => game?.act({ kind: "bid", count, face })}>Bid {count} × {face}</button>
        <button className="doubt" type="button" disabled={busy || !bid} onClick={() => game?.act({ kind: "call" })}>Liar!</button>
      </div>
    </>
  );
}

function Playing({ view: { state, busy, said, covered }, game }: PlayingProps<State, Game>) {
  const { players, dice, turn, phase, bid, each } = state;
  const over = phase === "over";
  const player = players[turn];
  const you = player.name === "You";
  const prompt = () => {
    if (said && busy) return said;
    if (player.bot) return `${player.name} is thinking`;
    if (covered) return `Pass the screen to ${player.name}`;
    if (busy) return said;
    return bid ? `${you ? "Raise" : `${player.name}, raise`} the bid, or call ${players[bid.by].name} a liar` : `${you ? "Start" : `${player.name}, start`} the bidding`;
  };
  return (
    <>
      <People turn={over ? undefined : turn} seats={players.map(({ name }, i) => ({ name, score: String(dice[i].length), about: "dice left", done: dice[i].length / each, dots: [dots[i].hex] }))} />
      {!over && (
        <div className="actions bids">
          <p className="said" role="status">{prompt()}</p>
          {covered && !busy ? <button className="main ready" type="button" onClick={() => game?.peek()}>Look under your cup</button> : <Bidding key={`${bid?.by} ${bid?.count} ${bid?.face} ${turn}`} state={state} busy={busy} game={game} />}
        </div>
      )}
      {!covered && !busy && <p className="unseen">Your dice: {dice[turn].join(", ")}. {total(state)} dice on the table.</p>}
    </>
  );
}

export const LiarsDice = createScreen<State, Action, Event, Options, Game>({
  id: "liars-dice",
  line: "Everyone hides their dice. Somebody is lying.",
  label: "Dice cups around a slate",
  pieces: "Cups",
  layout: "bid",
  seats: [2, 3, 4],
  options: { each: 5, wild: true },
  demo,
  help: (
    <>
      <p>Everyone shakes their dice and hides them under a cup. Then you take turns to bid on all the dice on the table together. &ldquo;4 × 5&rdquo; means there are at least four 5s.</p>
      <p>Each bid must have more dice, or the same number of dice with a higher face. If you don&apos;t believe the last bid, call &ldquo;Liar!&rdquo; and every cup is lifted.</p>
      <p>Whoever was wrong loses a die. The last person with dice wins. When 1s are wild, they count as any number.</p>
    </>
  ),
  load: () => import("./game.ts").then(({ Game }) => Game),
  begin: (people, options, first, last) => newGame(people, last ?? options, secure, first),
  Fields: ({ options, change }) => (
    <>
      <Choice name="each" label="Dice each" options={[[3, "3, quick"], [5, "5, classic"]]} value={options.each} change={(each) => change({ each })} />
      <label className="switch">
        <input type="checkbox" role="switch" checked={options.wild} onChange={(event) => change({ wild: event.target.checked })} />
        <span>1s are wild</span>
      </label>
    </>
  ),
  Playing,
  result({ players, turn, dice }) {
    const { name } = players[turn];
    const left = dice[turn].length;
    return { title: name === "You" ? "You won!" : `${name} won`, note: `With ${left} ${left === 1 ? "die" : "dice"} left.` };
  },
});
