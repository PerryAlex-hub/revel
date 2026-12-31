"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { type GameName, games, kinds } from "../games.ts";
import styles from "./home.module.css";
import { pictures } from "./pictures.ts";

type Kind = keyof typeof kinds | "all";
const never = () => () => {};
const tabs: [Kind, string][] = [["all", "All games"], ...(Object.entries(kinds) as [Kind, string][])];

function unfinished() {
  try {
    return games.filter(({ id }) => localStorage.getItem(id) !== null).map(({ id }) => id).join(" ");
  } catch {
    return "";
  }
}

function Tile({ id }: { id: GameName }) {
  const { name, about, seats: [, most] } = games.find((game) => game.id === id)!;
  const { src, width, height } = pictures[id];
  return (
    <Link href={`/${id}`}>
      <img src={src} width={width} height={height} alt="" loading="lazy" />
      <h3>{name}</h3>
      <p>{about}</p>
      <p className={styles.who}>1 to {most} players</p>
    </Link>
  );
}

export function Shelf() {
  const [kind, setKind] = useState<Kind>("all");
  const router = useRouter();
  const saved = useSyncExternalStore(never, unfinished, () => "").split(" ");
  const started = games.filter(({ id }) => saved.includes(id));
  const shown = games.filter((game) => kind === "all" || game.kind === kind);
  return (
    <>
      {started.length > 0 && (
        <section aria-labelledby="started">
          <h2 id="started">Finish your game</h2>
          <ul className={styles.started}>
            {started.map(({ id, name }) => (
              <li key={id}>
                <Link href={`/${id}`}>
                  <img src={pictures[id].src} width={96} height={64} alt="" />
                  <span>{name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="games">
        <div className={styles.head}>
          <h2 id="games">Pick a game</h2>
          <button type="button" onClick={() => router.push(`/${games[Math.floor(Math.random() * games.length)].id}`)}>Surprise me</button>
        </div>
        <div className={styles.tabs} role="group" aria-label="Kind of game">
          {tabs.map(([value, label]) => <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>{label}</button>)}
        </div>
        <ul className={styles.games}>{shown.map(({ id }) => <li key={id}><Tile id={id} /></li>)}</ul>
      </section>
    </>
  );
}
