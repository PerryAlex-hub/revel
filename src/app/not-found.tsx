import Link from "next/link";
import styles from "./home.module.css";

export default function NotFound() {
  return (
    <main className={styles.lost}>
      <h1>Nobody is at this table</h1>
      <p>The page you asked for isn&apos;t here.</p>
      <div className={styles.play}>
        <Link href="/">See the games</Link>
      </div>
    </main>
  );
}
