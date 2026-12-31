import type { Metadata } from "next";
import Link from "next/link";
import { CodeForm } from "../online/panels.tsx";
import styles from "./home.module.css";
import code from "./pictures/dead-and-wounded.webp";
import ludo from "./pictures/ludo.webp";
import tall from "./pictures/table-tall.webp";
import wide from "./pictures/table-wide.webp";
import { Continue, Level } from "./returning.tsx";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const games = [
  { href: "/ludo", save: "ludo", name: "Ludo", about: "Race your seeds home and send your rivals back to the start.", who: "2 to 4 players online or on one screen, or the computer", picture: ludo, alt: "A wooden Ludo board with red, green, yellow and blue seeds" },
  { href: "/dead-and-wounded", save: "dead-and-wounded", name: "Dead and Wounded", about: "Hide a number, then crack your rival's before they crack yours.", who: "2 players online or on one screen, or the computer", picture: code, alt: "A wooden box with four number wheels, and two slates of guesses" },
];
const next = [
  { kind: "Board and cards", names: ["Four in a row", "Snakes and ladders", "Shapes and numbers card game"] },
  { kind: "Guessing and bluffing", names: ["Liar's dice", "Guess my word", "Police and thief"] },
];

export default function Home() {
  return (
    <>
      <section className={styles.hero}>
        <picture>
          <source media="(min-width: 760px) and (min-aspect-ratio: 1/1)" srcSet={wide.src} width={wide.width} height={wide.height} />
          <img src={tall.src} width={tall.width} height={tall.height} alt="A Ludo board and a wooden number box on an indigo cloth, lit by a lantern" fetchPriority="high" />
        </picture>
        <div className={styles.top}>
          <span className={styles.brand}>Revel</span>
          <Level />
        </div>
        <div className={styles.words}>
          <h1>Pull up a chair</h1>
          <p>Free 3D games to play in your browser, alone or with friends. No sign-up.</p>
          <div className={styles.play}>
            {games.map(({ href, name }) => <Link key={href} href={href}>Play {name}</Link>)}
          </div>
        </div>
      </section>
      <main className={styles.page}>
        <section className={styles.join}>
          <div>
            <h2>Play with friends online</h2>
            <p>Open a game, choose friends online, and send them the link. No account needed.</p>
          </div>
          <CodeForm>Got a code from a friend?</CodeForm>
        </section>
        <section>
          <h2>On the table now</h2>
          <ul className={styles.games}>
            {games.map(({ href, save, name, about, who, picture, alt }) => (
              <li key={href}>
                <Link href={href}>
                  <img src={picture.src} width={picture.width} height={picture.height} alt={alt} loading="lazy" />
                  <h3>{name}</h3>
                  <p>{about}</p>
                  <p className={styles.who}>{who}</p>
                  <Continue save={save} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className={styles.next}>
          <div>
            <h2>Coming next</h2>
            <p>More games for the same table.</p>
          </div>
          {next.map(({ kind, names }) => (
            <div key={kind}>
              <h3>{kind}</h3>
              <ul>{names.map((name) => <li key={name}>{name}</li>)}</ul>
            </div>
          ))}
        </section>
      </main>
      <footer className={styles.footer}>
        <p>Revel is free and open source.</p>
        <a href="https://github.com/PerryAlex-hub/revel">See the code on GitHub</a>
      </footer>
    </>
  );
}
