"use client";

import { useLayoutEffect } from "react";
import { colours } from "../palette.ts";
import { createScreen, type PlayingProps } from "../play/screen.tsx";
import { Choice, People } from "../ui/parts.tsx";
import type { Game } from "./game.ts";
import type { Action, Event } from "./online.ts";
import { current, type Level, lines, newGame, pins, score, type State, winner } from "./rules.ts";

const dots = [colours[3], colours[0], colours[1], colours[2]];
const demo = newGame([{ name: "You", bot: false }, { name: "Zainab", bot: true }], 5);

function Playing({ view: { state, busy, said }, game }: PlayingProps<State, Game>) {
  const { players, frames, turn, phase, most, standing } = state;
  const over = phase === "over";
  const player = players[turn];
  const sheet = lines(frames[turn], most);
  const at = over ? -1 : current(state);

  useLayoutEffect(() => {
    if (busy) return;
    const type = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLButtonElement) return;
      if (event.key === "ArrowLeft") game?.nudge(-0.1);
      else if (event.key === "ArrowRight") game?.nudge(0.1);
      else if (event.key === " " || event.key === "ArrowUp") game?.roll();
      else return;
      event.preventDefault();
    };
    addEventListener("keydown", type);
    return () => removeEventListener("keydown", type);
  }, [busy, game]);

  const prompt = () => {
    if (busy) return said || (player.bot ? `${player.name} is bowling` : "");
    const who = player.name === "You" ? "" : `${player.name}: `;
    return standing.length === pins ? `${who}Drag the ball to move it, then swipe up` : `${who}${standing.length} left. Swipe up again`;
  };
  return (
    <>
      <People turn={over ? undefined : turn} seats={players.map(({ name }, i) => ({ name, score: String(score(frames[i])), about: "points", done: 0, dots: [dots[i].hex] }))} />
      {!over && (
        <ol className="sheet" aria-label={`${player.name}'s frames`}>
          {sheet.map(({ marks, total }, i) => (
            <li key={i} aria-current={i === at ? "true" : undefined}>
              <span>{marks.join(" ") || " "}</span>
              <b>{total ?? " "}</b>
            </li>
          ))}
        </ol>
      )}
      {!over && (
        <div className="actions">
          <p className="said" role="status">{prompt()}</p>
          <div className="moves">
            {!busy && (
              <>
                <button type="button" onClick={() => game?.nudge(-0.3)}>Move the ball left</button>
                <button type="button" onClick={() => game?.nudge(0.3)}>Move the ball right</button>
                <button type="button" onClick={() => game?.roll()}>Roll the ball</button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export const Bowling = createScreen<State, Action, Event, { most: number; level: Level }, Game>({
  id: "bowling",
  line: "Swipe to roll. Knock them all down.",
  label: "A bowling lane with ten pins",
  pieces: "Ball",
  layout: "lane",
  seats: [2, 3, 4],
  options: { most: 5, level: "normal" },
  demo,
  help: (
    <>
      <p>Drag the ball left or right, then swipe up to roll it. It goes where you swipe, and a faster swipe rolls it harder. Bend your swipe and the ball bends too.</p>
      <p>You get two rolls in each frame. All ten at once is a <b>strike</b>, and all ten in two rolls is a <b>spare</b>.</p>
      <p>A strike also counts the pins from your next two rolls, and a spare counts your next one. The game adds it all up for you. Aim just beside the front pin, not straight at it.</p>
      <p>On a keyboard, use the left and right arrows, then the space bar.</p>
    </>
  ),
  load: () => import("./game.ts").then(({ Game }) => Game),
  begin: (people, { most, level }, first, last) => newGame(people, last?.most ?? most, first, last?.level ?? level),
  Fields: ({ options, change, against }) => (
    <>
      {against === "computer" && <Choice name="level" label="Computer's skill" options={[["easy", "Easy"], ["normal", "Normal"], ["sharp", "Sharp"]]} value={options.level} change={(level) => change({ level })} />}
      <Choice name="most" label="Frames" options={[[5, "5, quick"], [10, "10, full game"]]} value={options.most} change={(most) => change({ most })} />
    </>
  ),
  Playing,
  result(state) {
    const best = winner(state);
    const note = `${state.players.map(({ name }, i) => `${name}: ${score(state.frames[i])}`).join(". ")}.`;
    if (best === undefined) return { title: "It's a draw", note };
    const { name } = state.players[best];
    return { title: name === "You" ? "You won!" : `${name} won`, note };
  },
});
