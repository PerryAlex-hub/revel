import { answer, type Guess, type Level, randomCode } from "./rules.ts";

function codes(length: number): number[][] {
  let all: number[][] = [[]];
  for (let i = 0; i < length; i++) all = all.flatMap((code) => Array.from({ length: 10 }, (_, digit) => digit).filter((digit) => !code.includes(digit)).map((digit) => [...code, digit]));
  return all;
}

export function possible(guesses: Guess[], length: number): number[][] {
  return codes(length).filter((code) =>
    guesses.every((guess) => {
      const { dead, wounded } = answer(code, guess.code);
      return dead === guess.dead && wounded === guess.wounded;
    }),
  );
}

const some = <T>(list: T[], count: number, random: () => number) => (list.length <= count ? list : Array.from({ length: count }, () => list[Math.floor(random() * list.length)]));

export function chooseGuess(guesses: Guess[], length: number, level: Level, random: () => number): number[] {
  if (guesses.length === 0) return randomCode(length, random);
  const remembered = level === "easy" ? guesses.filter(() => random() < 0.55) : guesses;
  const tried = new Set(guesses.map(({ code }) => code.join("")));
  const left = possible(remembered, length).filter((code) => !tried.has(code.join("")));
  if (level !== "sharp") return left[Math.floor(random() * left.length)];
  const sample = some(left, 260, random);
  const cost = (code: number[]) => {
    const groups = new Map<number, number>();
    for (const secret of sample) {
      const { dead, wounded } = answer(secret, code);
      groups.set(dead * 10 + wounded, (groups.get(dead * 10 + wounded) ?? 0) + 1);
    }
    return [...groups.values()].reduce((sum, size) => sum + size * size, 0);
  };
  return some(left, 70, random).map((code) => ({ code, cost: cost(code) })).sort((a, b) => a.cost - b.cost)[0].code;
}
