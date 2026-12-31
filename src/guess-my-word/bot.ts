import { alphabet, gap, type State } from "./rules.ts";
import { wordsOf } from "./words.ts";

const common = "EARIOTNSLCUDPMHGBYFVKWZXQJ";

export function chooseLetter({ seen, tried, length, level }: State, who: number, random: () => number): string {
  const [known, used] = [seen[1 - who], tried[1 - who]];
  const free = [...common].filter((letter) => !used.includes(letter));
  const luck = { easy: 0.55, normal: 0.2, sharp: 0 }[level];
  if (random() < luck) return free[Math.floor(random() * Math.min(9, free.length))];
  const missed = [...used].filter((letter) => !known.includes(letter));
  const fits = wordsOf(length).filter((word) => [...word].every((letter, i) => (known[i] === gap ? !used.includes(letter) : known[i] === letter) && !missed.includes(letter)));
  if (fits.length === 0) return free[0];
  const count = new Map(alphabet.map((letter) => [letter, fits.filter((word) => word.includes(letter)).length]));
  return free.reduce((best, letter) => (count.get(letter)! > count.get(best)! ? letter : best));
}
