"use client";

import { type ComponentType, type ReactNode, useEffect, useLayoutEffect, useState } from "react";
import { type GameName, titleOf } from "../games.ts";
import type { Link as Line } from "../online/link.ts";
import { CodeForm, Invite, Lobby, NameField, NeedsInternet, Notice, Rematch, Say, useName } from "../online/panels.tsx";
import { type Online, place, useOnline, type Wear } from "../online/use-online.ts";
import { useOffline } from "../offline.tsx";
import { loadProfile } from "../profile.ts";
import type { Stage } from "../stage/stage.ts";
import { Back, Choice, LevelBar, Looks, Over, Score, ScoreTarget, type Shout, TableControls, useShouts } from "../ui/parts.tsx";
import { Room, useRoom } from "../ui/room.tsx";
import type { View } from "./loop.ts";
import { matchOver, startRound, targets, winsOf } from "./match.ts";
import { savedGame } from "./save.ts";
import type { Base, Seated } from "./seated.ts";

export type Against = "computer" | "online" | "friends";
export type Playable<State, Action, Event> = {
  onChange: (view: View<State>) => void;
  onShout: (shout: Shout) => void;
  start(state: State, link?: Line<Action, Event, State>): void;
  preview(state: State): void;
  stop(): void;
  dress(): void;
};
export type PlayingProps<State, G> = { view: View<State>; game?: G };
export type Kit<State extends Base, Action, Event, Options, G extends Playable<State, Action, Event>> = {
  id: GameName;
  line: string;
  label: string;
  pieces: string;
  layout?: string;
  seats: number[];
  rounds?: boolean;
  options: Options;
  demo: State;
  help: ReactNode;
  load: () => Promise<new (stage: Stage) => G>;
  begin: (people: Seated[], options: Options, first: number, last?: State) => State;
  Fields: ComponentType<{ options: Options; change: (next: Partial<Options>) => void; against: Against }>;
  Playing: ComponentType<PlayingProps<State, G>>;
  result: (state: State) => { title: string; note: string };
};

const rivals = ["Zainab", "Emeka", "Tobi"];

export const dressed = <State extends Base>(state: State, me: number): State => ({
  ...state,
  players: state.players.map((player, i) => ({ ...player, bot: i !== me, name: i === me ? "You" : player.name })),
});

export function createScreen<State extends Base, Action, Event, Options extends object, G extends Playable<State, Action, Event>>(kit: Kit<State, Action, Event, Options, G>) {
  const wear: Wear<Event, State> = { state: dressed };

  const next = (state: State) => {
    const round = kit.begin(state.players.map(({ name, bot }) => ({ name, bot })), kit.options, (state.turn + 1) % state.players.length, state);
    return kit.rounds ? startRound(round, state.target, state) : round;
  };
  const finished = (state: State) => {
    const { title, note } = kit.result(state);
    if (!kit.rounds) return { title, note, more: "Play again" };
    const won = matchOver(state) ? state.players[winsOf(state).indexOf(state.target!)].name : undefined;
    return { title: won ? `${won} won the match!` : title, note, score: <Score state={state} />, more: won ? "Play a new match" : "Next round" };
  };

  return function Screen() {
    const [screen, setScreen] = useState<"start" | "looks" | "game">("start");
    const [match, setMatch] = useState<State>();
    const [view, setView] = useState<View<State>>();
    const [helpOpen, setHelpOpen] = useState(false);
    const { shout, shouts } = useShouts();
    const online = useOnline<Action, Event, State>(kit.id, wear, shout);
    const shown = place(online) ?? screen;
    const over = shown === "game" && view?.state.phase === "over";
    const { room, view: holder, ui, failed } = useRoom(kit.id, kit.label, kit.load, `${shown} ${online.room?.people.length} ${helpOpen} ${over}`);

    useLayoutEffect(() => {
      if (!room) return;
      const { stage, game } = room;
      void stage.look(stage.resting);
      const [state, link] = online.match ? [online.match.state, online.match.link] : [match];
      if (!state) {
        game.preview(kit.demo);
        return;
      }
      [game.onChange, game.onShout] = [setView, shout];
      game.start(state, link);
      return () => game.stop();
    }, [room, match, online.match, shout]);

    const begin = (state: State) => {
      setView(undefined);
      setMatch(state);
      setScreen("game");
    };
    const leave = () => {
      if (online.room) online.leave();
      setView(undefined);
      setMatch(undefined);
      setScreen("start");
    };
    const { more, ...result } = over ? finished(view!.state) : { more: "", title: "", note: "" };

    return (
      <Room view={holder} ui={ui} ready={Boolean(room)} failed={failed} screen={shown === "game" ? (kit.layout ?? "game") : "start"} over={over}>
        {shown === "invite" && <Invite online={online} />}
        {shown === "lobby" && <Lobby online={online} />}
        {shown === "start" && <Start online={online} begin={begin} looks={() => setScreen("looks")} helpOpen={helpOpen} openHelp={setHelpOpen} />}
        {shown === "looks" && <Looks dress={() => room?.game.dress()} done={() => setScreen("start")} pieces={kit.pieces} />}
        {shown === "game" && (
          <>
            <TableControls stage={room?.stage} leave={leave}>{online.match && <Say say={online.say} />}</TableControls>
            {view && <kit.Playing view={view} game={room?.game} />}
            {shouts}
            {online.match && !over && <Notice online={online} leave={leave} />}
            {over && (
              <Over {...result} reward={view!.reward}>
                {online.room ? <Rematch online={online} leave={leave}>{more}</Rematch> : (
                  <>
                    <button className="main" type="button" onClick={() => begin(next(view!.state))}>{more}</button>
                    <button type="button" onClick={leave}>Change the game</button>
                  </>
                )}
              </Over>
            )}
          </>
        )}
      </Room>
    );
  };

  function Start({ online, begin, looks, helpOpen, openHelp }: { online: Online; begin: (state: State) => void; looks: () => void; helpOpen: boolean; openHelp: (open: boolean) => void }) {
    const [against, setAgainst] = useState<Against>("computer");
    const [count, setCount] = useState(2);
    const [target, setTarget] = useState(targets[0]);
    const [options, setOptions] = useState(kit.options);
    const [name, setName, clean] = useName();
    const [saved, setSaved] = useState<State>();
    const [points, setPoints] = useState<number>();
    const offline = useOffline();
    const several = kit.seats.length > 1;

    useEffect(() => {
      setSaved(savedGame<State>(kit.id));
      const { played, points: earned } = loadProfile();
      if (played > 0) setPoints(earned);
    }, []);

    return (
      <section className="welcome">
        <Back />
        <h1>{titleOf(kit.id)}</h1>
        <p>{kit.line}</p>
        {points !== undefined && <LevelBar points={points} />}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (against === "online") {
              void online.create(kit.rounds ? { ...options, target } : options, clean);
              return;
            }
            const friends = against === "friends";
            const people = Array.from({ length: several ? count : 2 }, (_, i) => ({ name: friends ? `Player ${i + 1}` : ["You", ...rivals][i], bot: !friends && i > 0 }));
            const first = kit.begin(people, options, 0);
            begin(kit.rounds ? startRound(first, target) : first);
          }}
        >
          <Choice name="against" label="Play with" options={[["computer", "Computer"], ["online", several ? "Friends online" : "Friend online"], ["friends", several ? "Friends, one screen" : "Friend, one screen"]]} value={against} change={setAgainst} />
          {against === "online" && offline && <NeedsInternet />}
          {against === "online" && <NameField name={name} change={setName} />}
          {several && against !== "online" && <Choice name="count" label="Players" options={kit.seats.map((many): [number, string] => [many, String(many)])} value={count} change={setCount} />}
          <kit.Fields options={options} change={(next) => setOptions({ ...options, ...next })} against={against} />
          {kit.rounds && <ScoreTarget value={target} change={setTarget} />}
          <details open={helpOpen} onToggle={(event) => openHelp(event.currentTarget.open)}>
            <summary>How to play</summary>
            <div className="help">{kit.help}</div>
          </details>
          <button className="main" type="submit" disabled={against === "online" && (offline || !clean || online.busy)}>
            {against === "online" ? (online.busy ? "Opening a room" : "Open a room") : saved ? "Start a new game" : "Start playing"}
          </button>
          {online.problem && <p role="alert">{online.problem}</p>}
          {saved && <button type="button" onClick={() => begin(saved.phase === "over" ? next(saved) : saved)}>Continue last game{winsOf(saved).some(Boolean) && ` (${winsOf(saved).join("–")})`}</button>}
          <button type="button" onClick={looks}>Change cloth and {kit.pieces.toLowerCase()}</button>
        </form>
        <CodeForm />
      </section>
    );
  }
}
