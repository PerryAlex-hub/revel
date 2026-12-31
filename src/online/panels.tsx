"use client";

import Link from "next/link";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { titleOf } from "../games.ts";
import { useOffline } from "../offline.tsx";
import { IconButton } from "../ui/parts.tsx";
import { findRoom, savedName } from "./connection.ts";
import { cleanCode, cleanName, codeLength, patience, phrases } from "./messages.ts";
import type { Online } from "./use-online.ts";

export function CodeForm({ children }: { children?: ReactNode }) {
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const offline = useOffline();
  const go = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      const target = `/${await findRoom(code)}`;
      if (location.pathname === target) location.hash = code;
      else location.assign(`${target}#${code}`);
    } catch (error) {
      setProblem((error as Error).message);
    }
    setBusy(false);
  };
  return (
    <form className="code" onSubmit={go}>
      <label htmlFor="code">{children ?? "Have a code?"}</label>
      <div>
        <input id="code" value={code} onChange={(event) => setCode(cleanCode(event.target.value))} placeholder="ABCDE" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
        <button type="submit" disabled={busy || offline || code.length !== codeLength}>Join</button>
      </div>
      {offline ? <p>You&apos;re offline. Joining a friend needs the internet.</p> : problem && <p role="alert">{problem}</p>}
    </form>
  );
}

export function useName(): [string, (name: string) => void, string] {
  const [name, setName] = useState("");
  useEffect(() => setName(savedName()), []);
  return [name, setName, cleanName(name)];
}

export function NameField({ name, change }: { name: string; change: (name: string) => void }) {
  return (
    <label className="field">
      <span>Your name</span>
      <input value={name} onChange={(event) => change(event.target.value)} maxLength={20} placeholder="What friends call you" autoComplete="nickname" />
    </label>
  );
}

export const NeedsInternet = () => <p role="alert">You&apos;re offline. Playing friends online needs the internet, but the computer and one screen still work.</p>;

export function Invite({ online }: { online: Online }) {
  const [name, setName, clean] = useName();
  return (
    <section className="welcome">
      <Link className="brand" href="/">Revel</Link>
      <h1>{titleOf(online.game)}</h1>
      <p>You&apos;re invited to room <b className="roomcode">{online.invite}</b></p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          online.join(online.invite, clean);
        }}
      >
        <NameField name={name} change={setName} />
        <button className="main" type="submit" disabled={!clean || online.busy}>{online.busy ? "Joining" : "Join the game"}</button>
        <button type="button" onClick={online.leave}>Play something else</button>
        {(online.problem || online.broken) && <p role="alert">{online.problem || "Can't reach the room. Trying again."}</p>}
      </form>
    </section>
  );
}

export function Lobby({ online }: { online: Online }) {
  const { room } = online;
  const [copied, setCopied] = useState(false);
  if (!room) return null;
  const { code, people, seat, fewest, most } = room;
  const share = async () => {
    const url = `${location.origin}${location.pathname}#${code}`;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title: `${titleOf(online.game)} on Revel`, text: `Join my ${titleOf(online.game)} game on Revel. The code is ${code}.`, url }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(url).then(() => setCopied(true), () => {});
  };
  const enough = people.length >= fewest;
  return (
    <section className="welcome">
      <h1>{titleOf(online.game)}</h1>
      <p>Send your friends the link, or read them the code.</p>
      <p className="bigcode" aria-label={`Room code ${code.split("").join(" ")}`}>{[...code].map((letter, i) => <span key={i}>{letter}</span>)}</p>
      <form onSubmit={(event) => event.preventDefault()}>
        <button type="button" onClick={share} aria-live="polite">{copied ? "Link copied" : "Share the link"}</button>
        <ul className="guests" aria-label="People in the room">
          {people.map(({ name, here }, i) => <li key={name} data-here={here}>{name}{i === seat && " (you)"}{!here && <small>lost connection</small>}</li>)}
          {people.length < most && <li className="empty">{enough ? "Room for more" : "Waiting for someone to join"}</li>}
        </ul>
        {seat === 0 ? (
          <button className="main" type="button" disabled={!enough} onClick={online.start}>Start the game</button>
        ) : (
          <p role="status">Waiting for {people[0].name} to start</p>
        )}
        <button type="button" onClick={online.leave}>Leave the room</button>
      </form>
    </section>
  );
}

export function Notice({ online, leave }: { online: Online; leave: () => void }) {
  const { room, broken } = online;
  const key = room && `${room.match} ${room.count}`;
  const [slow, setSlow] = useState("");
  useEffect(() => {
    if (!key) return;
    const timer = setTimeout(() => setSlow(key), patience + 2000);
    return () => clearTimeout(timer);
  }, [key]);
  if (broken) return <div className="notice" role="status">Connection lost. Trying again.</div>;
  if (!room) return null;
  const { people, seat, waiting } = room;
  const gone = people.findIndex(({ left, covered }) => left && !covered);
  if (gone !== -1) {
    const { name } = people[gone];
    return (
      <div className="gone" role="alertdialog" aria-labelledby="gone" aria-describedby="choice">
        <h2 id="gone">{name} left the game</h2>
        <p id="choice">The computer can finish the game for {name}, or you can end it here.</p>
        <button className="main" type="button" autoFocus onClick={() => online.cover(gone)}>Let the computer play</button>
        <button type="button" onClick={leave}>{people.filter(({ left }) => !left).length > 2 ? "Leave the game" : "End the game"}</button>
      </div>
    );
  }
  const late = people.findIndex(({ here, covered }, i) => i !== seat && !covered && (!here || (slow === key && waiting.includes(i))));
  if (late === -1) return null;
  const { name, here } = people[late];
  return (
    <div className="notice" role="status">
      <span>{here ? `${name} is taking a while` : `${name} lost connection`}</span>
      <button type="button" onClick={() => online.cover(late)}>Let the computer play</button>
    </div>
  );
}

export function Say({ say }: { say: (phrase: number) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="say" onKeyDown={(event) => event.key === "Escape" && setOpen(false)}>
      <IconButton icon="say" label="Say something" expanded={open} press={() => setOpen(!open)} />
      {open && (
        <div className="phrases" role="group" aria-label="Say something">
          {phrases.map((phrase, i) => (
            <button
              key={phrase}
              type="button"
              onClick={() => {
                say(i);
                setOpen(false);
              }}
            >
              {phrase}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Rematch({ online, leave }: { online: Online; leave: () => void }) {
  const { room } = online;
  if (!room) return null;
  const asked = room.again.includes(room.seat);
  const others = room.people.filter(({ here }, i) => here && i !== room.seat && !room.again.includes(i)).map(({ name }) => name);
  const alone = !room.people.some(({ here }, i) => here && i !== room.seat);
  return (
    <>
      <button className="main" type="button" disabled={asked || alone} onClick={online.again}>
        {alone ? "Everyone else has left" : asked ? `Waiting for ${others.join(" and ")}` : "Play again"}
      </button>
      <button type="button" onClick={leave}>Leave the room</button>
    </>
  );
}
