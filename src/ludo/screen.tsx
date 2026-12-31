"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useState } from "react";
import { CodeForm, Invite, Lobby, NameField, NeedsInternet, Notice, Rematch, Say, useName } from "../online/panels.tsx";
import { type Online, place, useOnline, type Wear } from "../online/use-online.ts";
import { colours } from "../palette.ts";
import { useOffline } from "../offline.tsx";
import { loadProfile } from "../profile.ts";
import { Choice, LevelBar, Looks, Over, People, TableControls, useShouts } from "../ui/parts.tsx";
import { Room, useRoom } from "../ui/room.tsx";
import type { View } from "./game.ts";
import { home } from "./layout.ts";
import type { Action, Event } from "./online.ts";
import { homeCount, newGame, type Player, type State } from "./rules.ts";
import { savedGame, savedTally } from "./save.ts";
import { seat } from "./seats.ts";
import type { Tally } from "./tally.ts";

type Match = { state: State; tally?: Tally };

const load = () => import("./game.ts").then(({ Game }) => Game);
const rivals = ["Zainab", "Emeka", "Tobi"];
const demo: State = {
  ...newGame([0, 1, 2, 3].map((colour) => ({ name: "", bot: true, colours: [colour] })), { dice: 2 }),
  seeds: [[-1, 4, 23, -1], [-1, -1, 11, 53], [2, -1, -1, 30], [-1, 8, 17, 56]],
};

const wear: Wear<Event, State> = {
  state: (state, me) => ({ ...state, players: state.players.map((player, i) => ({ ...player, bot: i !== me, name: i === me ? "You" : player.name })) }),
};

function setup(count: number, friends: boolean, twoHouses: boolean): Player[] {
  const players = seat(Array.from({ length: count }, (_, i) => ({ name: ["You", ...rivals][i], bot: !friends && i > 0 })), twoHouses);
  if (!friends) return players;
  return players.map((player, i) => ({ ...player, name: count === 2 && twoHouses ? `Player ${i + 1}` : colours[player.colours[0]].name }));
}

export function Ludo() {
  const [screen, setScreen] = useState<"start" | "looks" | "game">("start");
  const [match, setMatch] = useState<Match>();
  const [view, setView] = useState<View>();
  const [rulesOpen, setRulesOpen] = useState(false);
  const { shout, shouts } = useShouts();
  const online = useOnline<Action, Event, State>("ludo", wear, shout);
  const shown = place(online) ?? screen;
  const over = shown === "game" && view?.state.phase === "over";
  const { room, view: holder, ui, failed } = useRoom("ludo", "Ludo board", load, `${shown} ${online.room?.people.length} ${rulesOpen} ${over}`);

  useLayoutEffect(() => {
    if (!room) return;
    const { stage, game } = room;
    void stage.look(stage.resting);
    if (online.match) {
      [game.onChange, game.onShout] = [setView, shout];
      game.start(online.match.state, undefined, online.match.link);
      return () => game.stop();
    }
    if (!match) {
      game.preview(demo);
      return;
    }
    [game.onChange, game.onShout] = [setView, shout];
    game.start(match.state, match.tally);
    return () => game.stop();
  }, [room, match, online.match, shout]);

  const begin = (next: Match) => {
    setView(undefined);
    setMatch(next);
    setScreen("game");
  };
  const leave = () => {
    if (online.room) online.leave();
    setView(undefined);
    setMatch(undefined);
    setScreen("start");
  };

  return (
    <Room view={holder} ui={ui} ready={Boolean(room)} failed={failed} screen={shown === "game" ? "game" : "start"} over={over}>
      {shown === "invite" && <Invite online={online} />}
      {shown === "lobby" && <Lobby online={online} />}
      {shown === "start" && <Start online={online} begin={begin} looks={() => setScreen("looks")} rulesOpen={rulesOpen} openRules={setRulesOpen} />}
      {shown === "looks" && <Looks dress={() => room?.game.dress()} done={() => setScreen("start")} pieces="Seeds" />}
      {shown === "game" && (
        <>
          <TableControls stage={room?.stage} leave={leave}>{online.match && <Say say={online.say} />}</TableControls>
          {view && <Playing view={view} game={room?.game} />}
          {shouts}
          {online.match && !over && <Notice online={online} leave={leave} />}
          {over && <Finished view={view!} begin={begin} leave={leave} online={online} />}
        </>
      )}
    </Room>
  );
}

function Start({ online, begin, looks, rulesOpen, openRules }: { online: Online; begin: (match: Match) => void; looks: () => void; rulesOpen: boolean; openRules: (open: boolean) => void }) {
  const [against, setAgainst] = useState<"computer" | "online" | "friends">("computer");
  const [name, setName, clean] = useName();
  const offline = useOffline();
  const [count, setCount] = useState(2);
  const [dice, setDice] = useState<1 | 2>(2);
  const [twoHouses, setTwoHouses] = useState(true);
  const [saved, setSaved] = useState<Match>();
  const [points, setPoints] = useState<number>();

  useEffect(() => {
    const state = savedGame();
    if (state) setSaved({ state, tally: savedTally() });
    const { played, points: earned } = loadProfile();
    if (played > 0) setPoints(earned);
  }, []);

  return (
    <section className="welcome">
      <Link className="brand" href="/">Revel</Link>
      <h1>Ludo</h1>
      <p>Pull up a chair. The board is ready.</p>
      {points !== undefined && <LevelBar points={points} />}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (against === "online") void online.create({ dice, twoHouses }, clean);
          else begin({ state: newGame(setup(count, against === "friends", twoHouses), { dice }) });
        }}
      >
        <Choice name="against" label="Play with" options={[["computer", "Computer"], ["online", "Friends online"], ["friends", "Friends, one screen"]]} value={against} change={setAgainst} />
        {against === "online" && offline && <NeedsInternet />}
        {against === "online" && <NameField name={name} change={setName} />}
        {against !== "online" && <Choice name="count" label="Players" options={[[2, "2"], [3, "3"], [4, "4"]]} value={count} change={setCount} />}
        <details open={rulesOpen} onToggle={(event) => openRules(event.currentTarget.open)}>
          <summary>House rules</summary>
          <Choice name="dice" label="Dice" options={[[1, "One"], [2, "Two"]]} value={dice} change={setDice} />
          {(count === 2 || against === "online") && (
            <label className="switch">
              <input type="checkbox" role="switch" checked={twoHouses} onChange={(event) => setTwoHouses(event.target.checked)} />
              <span>{against === "online" ? "Two houses each when two play" : "Two houses each"}</span>
            </label>
          )}
        </details>
        <button className="main" type="submit" disabled={against === "online" && (offline || !clean || online.busy)}>
          {against === "online" ? (online.busy ? "Opening a room" : "Open a room") : saved ? "Start a new game" : "Start playing"}
        </button>
        {online.problem && <p role="alert">{online.problem}</p>}
        {saved && <button type="button" onClick={() => begin(saved)}>Continue last game</button>}
        <button type="button" onClick={looks}>Change cloth and seeds</button>
      </form>
      <CodeForm />
    </section>
  );
}

type Controls = { roll(): void; pickDie(die: number): void; move(move: View["moves"][number]): void };

function Playing({ view, game }: { view: View; game?: Controls }) {
  const { state, moves, die, open, busy, rolled, said } = view;
  const player = state.players[state.turn];
  const over = state.phase === "over";
  const mine = !player.bot && !busy;
  const choosing = mine && state.phase === "move";
  const steps = state.dice[die ?? 0];
  const prompt = () => {
    if (said) return said;
    if (player.bot) return `${player.name} is playing`;
    if (!mine) return "";
    if (choosing) return `Tap a seed to move it ${steps} ${steps === 1 ? "step" : "steps"}`;
    return `${player.name === "You" ? "Your turn" : `${player.name}'s turn`} to roll`;
  };
  return (
    <>
      <People
        turn={over ? undefined : state.turn}
        seats={state.players.map((one) => {
          const [at, all] = [homeCount(state, one), one.colours.length * 4];
          return { name: one.name, score: `${at}/${all}`, about: "seeds home", done: at / all, dots: one.colours.map((colour) => colours[colour].hex) };
        })}
      />
      <div className="actions">
        <p className="said" role="status">{prompt()}</p>
        {choosing && state.dice.length > 1 && (
          <div className="dice" role="group" aria-label="Choose a die">
            {rolled.map((value, i) => (
              <button key={i} type="button" aria-pressed={i === die} disabled={!open.includes(i)} aria-label={open.includes(i) || state.used[i] ? undefined : `${value}, no seed can use it`} onClick={() => game?.pickDie(i)}>
                {value}
              </button>
            ))}
          </div>
        )}
        {!choosing && !over && (
          <button className={mine ? "main ready" : "main"} type="button" disabled={!mine} onClick={() => game?.roll()}>Roll</button>
        )}
        <div className="moves">
          {moves.map((move) => (
            <button key={`${move.colour} ${move.seed}`} type="button" onClick={() => game?.move(move)}>
              Move {colours[move.colour].name} seed {move.seed + 1} {move.land === home ? "home" : `${state.dice[move.die]} steps`}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function Finished({ view: { state, reward }, begin, leave, online }: { view: View; online: Online; begin: (match: Match) => void; leave: () => void }) {
  const winner = state.players[state.turn];
  return (
    <Over title={winner.name === "You" ? "You won!" : `${winner.name} won`} note={`All ${winner.colours.length * 4} seeds are home.`} reward={reward}>
      {online.room ? <Rematch online={online} leave={leave} /> : (<>
        <button className="main" type="button" onClick={() => begin({ state: newGame(state.players, state.rules, (state.turn + 1) % state.players.length) })}>Play again</button>
        <button type="button" onClick={leave}>Change the game</button>
      </>)}
    </Over>
  );
}
