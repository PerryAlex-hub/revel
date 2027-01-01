"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { CodeForm, Invite, Lobby, NameField, NeedsInternet, Notice, Rematch, Say, useName } from "../online/panels.tsx";
import { type Online, place, useOnline, type Wear } from "../online/use-online.ts";
import { useOffline } from "../offline.tsx";
import { loadProfile } from "../profile.ts";
import { Back, Choice, LevelBar, Looks, Over, People, TableControls, useShouts } from "../ui/parts.tsx";
import { Room, useRoom } from "../ui/room.tsx";
import type { View } from "./game.ts";
import type { Action, Event } from "./online.ts";
import { type Level, matchOver, newGame, nextRound, noLimit, scored, type State } from "./rules.ts";
import { savedGame } from "./save.ts";

const load = () => import("./game.ts").then(({ Game }) => Game);
const secure = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const demo: State = {
  players: [
    { name: "You", secret: [4, 0, 7, 2], guesses: [{ code: [1, 2, 3, 4], dead: 0, wounded: 2 }, { code: [4, 2, 5, 6], dead: 1, wounded: 1 }] },
    { name: "Zainab", secret: [8, 1, 5, 3], guesses: [{ code: [9, 0, 2, 7], dead: 1, wounded: 2 }] },
  ],
  length: 4,
  turn: 0,
  starter: 0,
  phase: "guess",
  wins: [1, 0],
  target: 3,
};

const flip = (at: number, me: number) => (me === 0 ? at : 1 - at);
const wear: Wear<Event, State> = {
  state(given, me) {
    const state = scored(given);
    const players = [state.players[me], state.players[1 - me]].map((player, i): State["players"][number] => (i === 0 ? { ...player, name: "You" } : { ...player, bot: "normal" }));
    return { ...state, players, turn: state.phase === "secret" ? 0 : flip(state.turn, me), starter: flip(state.starter, me), wins: [state.wins[me], state.wins[1 - me]] };
  },
  event: (event, me) => ({ ...event, by: flip(event.by, me) }),
  place: flip,
};

export function DeadAndWounded() {
  const [screen, setScreen] = useState<"start" | "looks" | "game">("start");
  const [match, setMatch] = useState<State>();
  const [view, setView] = useState<View>();
  const [helpOpen, setHelpOpen] = useState(false);
  const { shout, shouts } = useShouts();
  const online = useOnline<Action, Event, State>("dead-and-wounded", wear, shout);
  const shown = place(online) ?? screen;
  const over = shown === "game" && view?.state.phase === "over";
  const { room, view: holder, ui, failed } = useRoom("dead-and-wounded", "Number box and two slates", load, `${shown} ${online.room?.people.length} ${helpOpen} ${over}`);

  useLayoutEffect(() => {
    if (!room) return;
    const { stage, game } = room;
    void stage.look(stage.resting);
    if (online.match) {
      [game.onChange, game.onShout] = [setView, shout];
      game.start(online.match.state, online.match.link);
      return () => game.stop();
    }
    if (!match) {
      game.preview(demo, [4, 0, 2, 9]);
      return;
    }
    [game.onChange, game.onShout] = [setView, shout];
    game.start(match);
    return () => game.stop();
  }, [room, match, online.match, shout]);

  const begin = (next: State) => {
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
    <Room view={holder} ui={ui} ready={Boolean(room)} failed={failed} screen={shown === "game" ? "pad" : "start"} over={over}>
      {shown === "invite" && <Invite online={online} />}
      {shown === "lobby" && <Lobby online={online} />}
      {shown === "start" && <Start online={online} begin={begin} looks={() => setScreen("looks")} helpOpen={helpOpen} openHelp={setHelpOpen} />}
      {shown === "looks" && <Looks dress={() => room?.game.dress()} done={() => setScreen("start")} pieces="Number wheels" />}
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

function Start({ online, begin, looks, helpOpen, openHelp }: { online: Online; begin: (match: State) => void; looks: () => void; helpOpen: boolean; openHelp: (open: boolean) => void }) {
  const [against, setAgainst] = useState<"computer" | "online" | "friend">("computer");
  const [name, setName, clean] = useName();
  const offline = useOffline();
  const [level, setLevel] = useState<Level>("normal");
  const [length, setLength] = useState(4);
  const [target, setTarget] = useState(3);
  const [saved, setSaved] = useState<State>();
  const [points, setPoints] = useState<number>();

  useEffect(() => {
    setSaved(savedGame());
    const { played, points: earned } = loadProfile();
    if (played > 0) setPoints(earned);
  }, []);

  return (
    <section className="welcome">
      <Back />
      <h1>Dead and Wounded</h1>
      <p>Hide a number. Crack theirs before they crack yours.</p>
      {points !== undefined && <LevelBar points={points} />}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (against === "online") {
            void online.create({ length, target }, clean);
            return;
          }
          const players = against === "computer" ? [{ name: "You" }, { name: "Zainab", bot: level }] : [{ name: "Player 1" }, { name: "Player 2" }];
          begin(newGame(players, length, secure, 0, target));
        }}
      >
        <Choice name="against" label="Play with" options={[["computer", "Computer"], ["online", "Friend online"], ["friend", "Friend, one screen"]]} value={against} change={setAgainst} />
        {against === "online" && offline && <NeedsInternet />}
        {against === "online" && <NameField name={name} change={setName} />}
        {against === "computer" && <Choice name="level" label="Computer's skill" options={[["easy", "Easy"], ["normal", "Normal"], ["sharp", "Sharp"]]} value={level} change={setLevel} />}
        <Choice name="length" label="Digits" options={[[3, "3, quick"], [4, "4, classic"]]} value={length} change={setLength} />
        <Choice name="target" label="First to" options={[[3, "3 wins"], [5, "5 wins"], [noLimit, "No limit"]]} value={target} change={setTarget} />
        <details open={helpOpen} onToggle={(event) => openHelp(event.currentTarget.open)}>
          <summary>How to play</summary>
          <div className="help">
            <p>Each player hides a number with no digit repeated, then you take turns to guess.</p>
            <p><b className="dead">Dead</b> is a right digit in the right place. <b className="wounded">Wounded</b> is a right digit in the wrong place.</p>
            <p>Crack the number to win the round. The score keeps counting until someone wins the match.</p>
            <p>If the number is 4072 and you guess 4720, you get 1 dead (the 4) and 3 wounded.</p>
          </div>
        </details>
        <button className="main" type="submit" disabled={against === "online" && (offline || !clean || online.busy)}>
          {against === "online" ? (online.busy ? "Opening a room" : "Open a room") : saved ? "Start a new game" : "Start playing"}
        </button>
        {online.problem && <p role="alert">{online.problem}</p>}
        {saved && <button type="button" onClick={() => begin(saved)}>Continue last game{Math.max(...saved.wins) > 0 && ` (${saved.wins.join("–")})`}</button>}
        <button type="button" onClick={looks}>Change cloth and wheels</button>
      </form>
      <CodeForm />
    </section>
  );
}

type Controls = { press(digit: number): void; rub(): void; fill(): void; submit(): void };

function Playing({ view: { state, entry, busy, said }, game }: { view: View; game?: Controls }) {
  const [crossing, setCrossing] = useState(false);
  const [crossed, setCrossed] = useState<number[]>([]);
  const { players, turn, phase, length, wins, target } = state;
  const [player, other] = [players[turn], players[1 - turn]];
  const solo = players.some(({ bot }) => bot);
  const secret = phase === "secret";
  const over = phase === "over";
  const full = !entry.includes(undefined);

  useLayoutEffect(() => {
    if (busy) return;
    const type = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^[0-9]$/.test(event.key)) game?.press(Number(event.key));
      else if (event.key === "Backspace") game?.rub();
      else if (event.key === "Enter" && !(event.target instanceof HTMLButtonElement)) game?.submit();
    };
    addEventListener("keydown", type);
    return () => removeEventListener("keydown", type);
  }, [busy, game]);

  const prompt = () => {
    if (busy) return said || (player.bot ? `${player.name} is guessing your number` : "");
    if (secret) return solo ? "Pick your secret number" : `${player.name}, pick a secret number. ${other.name}, look away!`;
    if (crossing) return "Tap digits you have ruled out";
    return solo ? `Guess ${other.name}'s number` : `${player.name}, guess ${other.name}'s number`;
  };
  const tap = (digit: number) => {
    if (crossing) setCrossed(crossed.includes(digit) ? crossed.filter((other) => other !== digit) : [...crossed, digit]);
    else game?.press(digit);
  };

  return (
    <>
      <People
        turn={over || secret ? undefined : turn}
        seats={players.map(({ name, guesses }, i) => ({
          name,
          score: target === noLimit ? String(wins[i]) : `${wins[i]}/${target}`,
          about: target === noLimit ? `${wins[i]} rounds won` : `${wins[i]} of ${target} rounds won`,
          done: Math.max(0, ...guesses.map(({ dead }) => dead)) / length,
        }))}
      />
      <div className="actions pad">
        <p className="said" role="status">{prompt()}</p>
        <div className="keys" role="group" aria-label="Digits">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((digit) => (
            <button
              key={digit}
              type="button"
              data-crossed={(!secret && crossed.includes(digit)) || undefined}
              aria-label={!secret && crossed.includes(digit) ? `${digit}, ruled out` : String(digit)}
              disabled={busy || (!crossing && (full || entry.includes(digit)))}
              onClick={() => tap(digit)}
            >
              {digit}
            </button>
          ))}
        </div>
        <div className="row">
          {secret ? (
            <button type="button" disabled={busy} onClick={() => game?.fill()}>Pick for me</button>
          ) : (
            solo && <button type="button" aria-pressed={crossing} disabled={busy} onClick={() => setCrossing(!crossing)}>Rule out</button>
          )}
          <button type="button" disabled={busy || entry.every((digit) => digit === undefined)} onClick={() => game?.rub()}>Delete</button>
          <button className="main" type="button" disabled={busy || !full} onClick={() => { setCrossing(false); game?.submit(); }}>{secret ? "Lock it in" : "Guess"}</button>
        </div>
      </div>
      <ul className="unseen">
        {players.flatMap(({ name, guesses }) => guesses.map(({ code, dead, wounded }) => <li key={`${name} ${code.join("")}`}>{name}: {code.join(" ")}, {dead} dead, {wounded} wounded</li>))}
      </ul>
    </>
  );
}

function Finished({ view: { state, reward }, begin, leave, online }: { view: View; online: Online; begin: (match: State) => void; leave: () => void }) {
  const { players, turn, wins, target } = state;
  const done = matchOver(state);
  const [winner, loser] = [players[turn], players[1 - turn]];
  const tries = `${winner.guesses.length} ${winner.guesses.length === 1 ? "guess" : "guesses"}`;
  const note = winner.bot ? `${winner.name}'s number was ${winner.secret.join("")}.` : `${loser.name}'s number was ${loser.secret.join("")}. ${winner.name} got it in ${tries}.`;
  const score = (
    <>
      <p className="tally" aria-label={`Score: ${players.map(({ name }, i) => `${name} ${wins[i]}`).join(", ")}`}>
        <span>{players[0].name}</span> <b>{wins[0]} – {wins[1]}</b> <span>{players[1].name}</span>
      </p>
      {!done && target !== noLimit && <p className="aim">First to {target} wins the match</p>}
    </>
  );
  return (
    <Over title={done ? `${winner.name} won the match!` : winner.name === "You" ? "You cracked it!" : `${winner.name} cracked it`} note={note} score={score} reward={reward}>
      {online.room ? <Rematch online={online} leave={leave}>{done ? "Play a new match" : "Next round"}</Rematch> : (<>
        <button className="main" type="button" onClick={() => begin(nextRound(state, secure))}>{done ? "Play a new match" : "Next round"}</button>
        <button type="button" onClick={leave}>Change the game</button>
      </>)}
    </Over>
  );
}
