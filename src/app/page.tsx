import type { Metadata } from "next";
import { CodeForm } from "../online/panels.tsx";
import styles from "./home.module.css";
import tall from "./pictures/table-tall.webp";
import wide from "./pictures/table-wide.webp";
import { Level, OfflineNote } from "./returning.tsx";
import { Shelf } from "./shelf.tsx";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return (
    <>
      <section className={styles.hero}>
        <picture>
          <source media="(min-width: 760px) and (min-aspect-ratio: 1/1)" srcSet={wide.src} width={wide.width} height={wide.height} />
          <img src={tall.src} width={tall.width} height={tall.height} alt="" fetchPriority="high" />
        </picture>
        <div className={styles.top}>
          <span className={styles.brand}>Revel</span>
          <Level />
        </div>
        <div className={styles.words}>
          <h1>Pull up a chair</h1>
          <p>Free 3D games to play in your browser, alone or with friends. No sign-up.</p>
          <CodeForm>Got a code from a friend?</CodeForm>
        </div>
      </section>
      <main className={styles.page}>
        <Shelf />
        <p className={styles.soon}>Coming next: a shapes and numbers card game, Guess my word, and Police and thief.</p>
      </main>
      <footer className={styles.footer}>
        <OfflineNote />
        <p>Revel is free and open source. <a href="https://github.com/PerryAlex-hub/revel">See the code on GitHub</a></p>
      </footer>
    </>
  );
}
