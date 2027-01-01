"use client";

import Link from "next/link";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { matchOver, noLimit, winsOf } from "../play/match.ts";
import { effects, isOn, setOn } from "../audio/sound.ts";
import { badges, cloths, finishes, levelOf, loadProfile, pointsFor, type Profile, type Reward, saveProfile } from "../profile.ts";
import type { Stage } from "../stage/stage.ts";

const icons = {
  back: "M19 12H5M11 5l-7 7 7 7",
  left: "M4 11a8 8 0 1 1 2.4 6.7M4 4v7h7",
  right: "M20 11a8 8 0 1 0-2.4 6.7M20 4v7h-7",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  centre: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M12 12h.01",
  top: "M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  say: "M4 5h16v11H10l-5 4v-4H4z",
  effects: "M4 9.5v5h3.5L13 19V5L7.5 9.5zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11",
};

export function IconButton({ icon, label, press, pressed, expanded }: { icon: keyof typeof icons; label: string; press: () => void; pressed?: boolean; expanded?: boolean }) {
  return (
    <button type="button" className="icon" aria-label={label} title={label} aria-pressed={pressed} aria-expanded={expanded} onClick={press}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={icons[icon]} />
      </svg>
    </button>
  );
}

export const Back = () => (
  <Link className="back" href="/">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={icons.back} />
    </svg>
    All games
  </Link>
);

function SoundButton({ channel, label }: { channel: "music" | "effects"; label: string }) {
  const [on, change] = useState(() => isOn(channel));
  const press = () => {
    setOn(channel, !on);
    change(!on);
  };
  return <IconButton icon={channel} label={label} press={press} pressed={on} />;
}

export function TableControls({ stage, leave, children }: { stage?: Stage; leave: () => void; children?: ReactNode }) {
  return (
    <>
      <header>
        <button type="button" className="back" onClick={leave}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={icons.back} />
          </svg>
          Leave
        </button>
        <div className="tools">
          {children}
          <IconButton icon="top" label="See from above" press={() => void stage?.look(stage.tilt > 1.4 ? stage.resting : 1.5)} />
          <IconButton icon="centre" label="Centre the board" press={() => void stage?.look(stage.resting)} />
          <SoundButton channel="music" label="Music" />
          <SoundButton channel="effects" label="Sounds" />
        </div>
      </header>
      <div className="camera turns">
        <IconButton icon="left" label="Turn the board left" press={() => stage?.turnBy(-Math.PI / 4)} />
        <IconButton icon="right" label="Turn the board right" press={() => stage?.turnBy(Math.PI / 4)} />
      </div>
      <div className="camera zooms">
        <IconButton icon="plus" label="Zoom in" press={() => stage?.zoomBy(1.4)} />
        <IconButton icon="minus" label="Zoom out" press={() => stage?.zoomBy(1 / 1.4)} />
      </div>
    </>
  );
}

export function LevelBar({ points }: { points: number }) {
  const level = levelOf(points);
  const [from, to] = [pointsFor(level), pointsFor(level + 1)];
  return (
    <div className="level">
      <b>Level {level}</b>
      <div className="bar" role="progressbar" aria-label="Points to the next level" aria-valuemin={0} aria-valuemax={to - from} aria-valuenow={points - from}>
        <i style={{ width: `${((points - from) / (to - from)) * 100}%` }} />
      </div>
      <span>{to - points} to go</span>
    </div>
  );
}

export function Choice<T extends string | number>({ name, label, options, value, change }: { name: string; label: string; options: [T, string][]; value: T; change: (value: T) => void }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="options">
        {options.map(([option, text]) => (
          <label key={option}>
            <input type="radio" name={name} value={option} checked={option === value} onChange={() => change(option)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export type Seat = { name: string; score: string; about: string; done: number; dots?: string[]; won?: string };

export function People({ seats, turn }: { seats: Seat[]; turn?: number }) {
  return (
    <ul className="people">
      {seats.map(({ name, score, about, done, dots = [], won }, i) => (
        <li key={name} aria-current={i === turn ? "true" : undefined}>
          <span className="dots">{dots.map((shade) => <i key={shade} style={{ background: shade }} />)}</span>
          <span className="name">{name}</span>
          <span className="count" aria-label={about}>{score}</span>
          {won !== undefined && <span className="won" aria-label={`${won} rounds won`}>{won}</span>}
          <span className="track"><i style={{ width: `${done * 100}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}

export type Shout = { text: string; big: boolean; by?: number };
type Heard = Shout & { id: number };

export function useShouts() {
  const [big, setBig] = useState<Heard>();
  const [small, setSmall] = useState<Heard>();
  const count = useRef(0);
  const hush = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [shout] = useState(() => (said: Shout) => {
    const heard = { ...said, id: ++count.current };
    if (said.big) {
      setBig(heard);
      return;
    }
    setSmall(heard);
    clearTimeout(hush.current);
    hush.current = setTimeout(() => setSmall(undefined), 2400);
  });
  const shouts = (
    <>
      <p className="banner" aria-hidden="true">{big && <span key={big.id}>{big.text}</span>}</p>
      {small && <Bubble key={small.id} {...small} />}
    </>
  );
  return { shout, shouts };
}

function Bubble({ text, by }: Shout) {
  const bubble = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const element = bubble.current!;
    const chip = document.querySelectorAll(".people li")[by ?? 0]?.getBoundingClientRect();
    if (!chip) return;
    const half = element.offsetWidth / 2;
    element.style.left = `${Math.max(12 + half, Math.min(innerWidth - 12 - half, chip.left + chip.width / 2))}px`;
    element.style.top = `${chip.bottom + 10}px`;
  }, [by]);
  return <p className="bubble" ref={bubble}>{text}</p>;
}

export function Over({ title, note, score, reward, children }: { title: string; note: string; score?: ReactNode; reward?: Reward; children: ReactNode }) {
  return (
    <div className="over">
      <h2>{title}</h2>
      <p>{note}</p>
      {score}
      {reward && (
        <>
          <p className="points">+{reward.points} points</p>
          <LevelBar points={loadProfile().points} />
          {reward.after > reward.before && <p className="news">You reached level {reward.after}!</p>}
          {reward.badges.map((id) => <p key={id} className="badge"><b>{badges[id].name}</b> {badges[id].how}</p>)}
          {reward.unlocked.length > 0 && <p className="news">Unlocked: {reward.unlocked.join(", ")}</p>}
        </>
      )}
      {children}
    </div>
  );
}

type Scored = { players: { name: string }[]; phase: string; wins?: number[]; target?: number };

export const outOf = (wins: number, target?: number) => (target ? `${wins}/${target}` : String(wins));

export function Score({ state }: { state: Scored }) {
  const { players, target } = state;
  const wins = winsOf(state);
  return (
    <>
      <p className="tally" aria-label={`Score: ${players.map(({ name }, i) => `${name} ${wins[i]}`).join(", ")}`}>
        <span>{players[0].name}</span> <b>{wins[0]} – {wins[1]}</b> <span>{players[1].name}</span>
      </p>
      {Boolean(target) && !matchOver(state) && <p className="aim">First to {target} wins the match</p>}
    </>
  );
}

export const ScoreTarget = ({ value, change }: { value: number; change: (target: number) => void }) => (
  <Choice name="target" label="First to" options={[[3, "3 wins"], [5, "5 wins"], [noLimit, "No limit"]]} value={value} change={change} />
);

export function Looks({ dress, done, pieces }: { dress: () => void; done: () => void; pieces?: string }) {
  const [profile, setProfile] = useState<Profile>(loadProfile);
  const level = levelOf(profile.points);
  const pick = (kind: "cloth" | "finish", label: string, options: { id: string; name: string; level: number; ground?: string }[]) => (
    <fieldset>
      <legend>{label}</legend>
      <div className="looks">
        {options.map(({ id, name, level: needs, ground }) => (
          <label key={id}>
            <input
              type="radio"
              name={kind}
              value={id}
              checked={profile[kind] === id}
              disabled={needs > level}
              onChange={() => {
                const next = { ...profile, [kind]: id };
                saveProfile(next);
                setProfile(next);
                effects.tap();
                dress();
              }}
            />
            <span>
              {ground && <i style={{ background: ground }} />}
              {name}
              {needs > level && <small>Level {needs}</small>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
  return (
    <section className="welcome">
      <h1>Your table</h1>
      <p>Play the computer, or friends online, to earn points and unlock more.</p>
      <form onSubmit={(event) => event.preventDefault()}>
        <LevelBar points={profile.points} />
        {pick("cloth", "Cloth", cloths)}
        {pieces && pick("finish", pieces, finishes)}
        <fieldset>
          <legend>Badges</legend>
          <ul className="badges">
            {Object.entries(badges).map(([id, { name, how }]) => (
              <li key={id} data-earned={profile.badges.includes(id)}>
                <b>{name}</b>
                <small>{how}</small>
              </li>
            ))}
          </ul>
        </fieldset>
        <button className="main" type="button" onClick={done}>Done</button>
      </form>
    </section>
  );
}
