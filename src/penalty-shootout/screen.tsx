"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { colours } from "../palette.ts";
import { winsOf } from "../play/match.ts";
import { createScreen, type PlayingProps } from "../play/screen.tsx";
import { Choice, outOf, People } from "../ui/parts.tsx";
import type { Game } from "./game.ts";
import type { Action, Event } from "./online.ts";
import { goals, kicksOf, type Level, newGame, type State, sudden, winner } from "./rules.ts";

const dots = [colours[3].hex, colours[0].hex];
const demo = newGame([{ name: "You", bot: false }, { name: "Zainab", bot: true }], 5);
const spots = [["Top left", -2.8, 1.9], ["Top right", 2.8, 1.9], ["Bottom left", -2.8, 0.4], ["Bottom right", 2.8, 0.4], ["Middle", 0, 1]] as const;
const words = { goal: "scored", saved: "saved", post: "hit the post", wide: "missed" };

function Kicks({ state }: { state: State }) {
  const many = Math.max(state.most, Math.ceil(state.kicks.length / 2));
  const from = Math.max(0, many - 5);
  return (
    <div className="kicks">
      {state.players.map(({ name }, i) => {
        const mine = kicksOf(state, i);
        return (
          <ol key={i} aria-label={`${name}'s kicks`}>
            {Array.from({ length: many - from }, (_, at) => {
              const ending = mine[from + at]?.ending;
              return (
                <li key={at} data-ending={ending && (ending === "goal" ? "in" : "out")} aria-label={ending ? words[ending] : "not taken"}>
                  {ending ? (ending === "goal" ? "✓" : "✕") : ""}
                </li>
              );
            })}
          </ol>
        );
      })}
    </div>
  );
}

function Playing({ view: { state, busy, said, covered }, game }: PlayingProps<State, Game>) {
  const { players, turn, phase, kicker } = state;
  const over = phase === "over";
  const player = players[turn];
  const keeping = phase === "dive";
  const meter = useRef<HTMLDivElement>(null);
  const shooting = !busy && !covered && !keeping;

  useEffect(() => {
    if (!game) return;
    game.onPower = (power) => {
      if (!meter.current) return;
      meter.current.hidden = power === undefined;
      meter.current.style.setProperty("--power", String(power ?? 0));
    };
    return () => {
      game.onPower = () => {};
    };
  }, [game]);

  useLayoutEffect(() => {
    if (!game || covered || over) return;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-0.3, 0], ArrowRight: [0.3, 0], ArrowUp: [0, 0.25], ArrowDown: [0, -0.25] };
    const held = new Set<string>();
    const holds = (key: string) => Number(held.has(key));
    const across = () => holds("ArrowRight") - holds("ArrowLeft");
    const type = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLButtonElement) return;
      const move = moves[event.key];
      if (!move && event.key !== " ") return;
      event.preventDefault();
      if (event.repeat && event.key === " ") return;
      held.add(event.key);
      if (shooting && event.key === " ") game.go();
      else if (shooting && event.shiftKey && move[0]) game.curl(move[0]);
      else if (shooting) game.nudge(move[0], move[1]);
      else if (event.key === " ") game.nudge(across(), holds("ArrowUp"));
      else if (move[0]) game.step(-across());
    };
    const lift = ({ key }: KeyboardEvent) => {
      held.delete(key);
      if (moves[key]?.[0]) game.step(-across());
    };
    addEventListener("keydown", type);
    addEventListener("keyup", lift);
    return () => {
      removeEventListener("keydown", type);
      removeEventListener("keyup", lift);
    };
  }, [covered, over, shooting, game]);

  const prompt = () => {
    if (busy && said) return said;
    if (player.bot) return keeping ? "" : `Slide to move. ${player.name} is about to shoot`;
    if (busy) return "";
    if (covered) return `${players[kicker].name} has aimed. Pass the screen to ${player.name}, the keeper`;
    const text = keeping ? "Slide to move. Swipe to dive when the ball is kicked!" : "Drag up to aim. Draw a curve to bend it";
    return player.name === "You" ? text : `${player.name}: ${text}`;
  };
  return (
    <>
      <People turn={over ? undefined : turn} seats={players.map(({ name }, i) => ({ name, score: String(goals(state, i)), about: "goals", done: 0, dots: [dots[i]], won: outOf(winsOf(state)[i], state.target) }))} />
      {!over && <Kicks state={state} />}
      <div className="power" ref={meter} hidden aria-hidden="true"><i /></div>
      {!over && (
        <div className="actions">
          {sudden(state) && !busy && !covered && <p className="night">Sudden death</p>}
          <p className="said" role="status">{prompt()}</p>
          {covered && !busy && <button className="main ready" type="button" onClick={() => game?.peek()}>I&apos;m {player.name}</button>}
          <div className="moves">
            {!busy && !covered && spots.map(([name, x, y]) => <button key={name} type="button" onClick={() => game?.pick({ x, y })}>{keeping ? "Dive" : "Shoot"}: {name.toLowerCase()}</button>)}
          </div>
        </div>
      )}
    </>
  );
}

export const PenaltyShootout = createScreen<State, Action, Event, { most: number; level: Level }, Game>({
  id: "penalty-shootout",
  line: "Pick your corner. Then get in goal.",
  label: "A football goal in a full stadium",
  pieces: "Ball",
  layout: "lane",
  seats: [2],
  rounds: true,
  options: { most: 5, level: "normal" },
  demo,
  help: (
    <>
      <p>You take turns to shoot and to keep goal. Most goals wins. If it&apos;s level at the end, you go on one kick each until someone is ahead.</p>
      <p><b>To shoot,</b> hold and drag up. The ball follows the line you draw: drag straight and it goes straight, drag in a curve and it bends. The circle shows how far off it could land, and it grows with power. Power goes up and down while you hold, so let go when you like it. In a hurry? A quick flick shoots too.</p>
      <p><b>In goal,</b> slide your finger to move the keeper along the line, before and after the kick. Once the ball is kicked, swipe to dive that way, or tap the place you want to reach. Dive too late and you won&apos;t get there.</p>
      <p>The normal and sharp computers remember where you like to shoot.</p>
      <p>On a keyboard, aim with the arrows, hold shift with left or right to bend, press space to start the power and space again to shoot. In goal, hold left or right to move and press space to dive that way. Add the up arrow for the top corner.</p>
    </>
  ),
  load: () => import("./game.ts").then(({ prepare }) => prepare()),
  begin: (people, { most, level }, first, last) => newGame(people, last?.most ?? most, first, last?.level ?? level),
  Fields: ({ options, change, against }) => (
    <>
      {against === "computer" && <Choice name="level" label="Computer's skill" options={[["easy", "Easy"], ["normal", "Normal"], ["sharp", "Sharp"]]} value={options.level} change={(level) => change({ level })} />}
      <Choice name="most" label="Kicks each" options={[[3, "3, quick"], [5, "5, classic"]]} value={options.most} change={(most) => change({ most })} />
    </>
  ),
  Playing,
  result(state) {
    const { name } = state.players[winner(state)!];
    return { title: name === "You" ? "You won!" : `${name} won`, note: `Goals. ${state.players.map(({ name }, i) => `${name}: ${goals(state, i)}`).join(". ")}.` };
  },
});
