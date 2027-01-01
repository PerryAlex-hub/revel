export type Result = { won: boolean; rivals: number; extra: number; badges: string[] };
export type Profile = { points: number; wins: number; played: number; streak: number; badges: string[]; cloth: string; finish: string };
export type Cloth = (typeof cloths)[number];
export type Finish = (typeof finishes)[number];
export type Reward = { points: number; before: number; after: number; badges: string[]; unlocked: string[] };

export const badges: Record<string, { name: string; how: string }> = {
  first: { name: "First win", how: "Win a game against the computer or a friend online" },
  hunter: { name: "Hunter", how: "Knock out 3 seeds in one game" },
  untouched: { name: "Untouchable", how: "Win without losing a seed" },
  lucky: { name: "Lucky hands", how: "Roll 3 double sixes in one game" },
  breaker: { name: "Code breaker", how: "Crack a 4-digit number in 5 guesses or fewer" },
  mind: { name: "Sharp mind", how: "Crack a 4-digit number before the sharp computer" },
  line: { name: "Straight line", how: "Beat the sharp computer at Four in a row" },
  climber: { name: "Snake charmer", how: "Win Snakes and ladders without a single bite" },
  liar: { name: "Straight face", how: "Win Liar's dice with 3 or more dice left" },
  clean: { name: "Clean hands", how: "Win Last Card while a rival still holds 5 cards" },
  speller: { name: "Word detective", how: "Find a word with 2 wrong letters or fewer" },
  badge: { name: "Long arm of the law", how: "Catch the thief within 3 nights" },
  shadow: { name: "Shadow", how: "Get away from the police on every night" },
  turkey: { name: "Turkey", how: "Bowl three strikes in a row" },
  hands: { name: "Safe hands", how: "Save 3 penalties in one shootout" },
  ice: { name: "Ice cold", how: "Score every penalty in a shootout" },
  streak: { name: "On fire", how: "Win 3 games in a row" },
};

export const cloths = [
  { id: "indigo", name: "Indigo", level: 1, ground: "#17255a", line: "#7f95d1", night: "#0b1230" },
  { id: "clay", name: "Clay", level: 2, ground: "#6b2a1c", line: "#e0a184", night: "#24100c" },
  { id: "forest", name: "Forest", level: 3, ground: "#12433a", line: "#7fc3a8", night: "#071d1a" },
  { id: "gold", name: "Black and gold", level: 5, ground: "#17130f", line: "#d1a24a", night: "#0a0806" },
];
export const finishes = [
  { id: "glazed", name: "Glazed", level: 1, roughness: 0.2, metalness: 0 },
  { id: "satin", name: "Satin", level: 2, roughness: 0.55, metalness: 0 },
  { id: "metal", name: "Metal", level: 4, roughness: 0.26, metalness: 0.82 },
];

export const newProfile = (): Profile => ({ points: 0, wins: 0, played: 0, streak: 0, badges: [], cloth: "indigo", finish: "glazed" });

export const pointsFor = (level: number) => 50 * level * (level - 1);
export function levelOf(points: number): number {
  let level = 1;
  while (points >= pointsFor(level + 1)) level += 1;
  return level;
}

export function reward(profile: Profile, { won, rivals, extra, badges: earned }: Result): { profile: Profile; reward: Reward } {
  const points = 20 + (won ? 40 + rivals * 20 : 0) + extra;
  const streak = won ? profile.streak + 1 : 0;
  const fresh = [...(won ? ["first"] : []), ...earned, ...(streak >= 3 ? ["streak"] : [])].filter((id) => !profile.badges.includes(id));
  const [before, after] = [levelOf(profile.points), levelOf(profile.points + points)];
  return {
    profile: { ...profile, points: profile.points + points, wins: profile.wins + (won ? 1 : 0), played: profile.played + 1, streak, badges: [...profile.badges, ...fresh] },
    reward: { points, before, after, badges: fresh, unlocked: [...cloths, ...finishes].filter(({ level }) => level > before && level <= after).map(({ name }) => name) },
  };
}

export function loadProfile(): Profile {
  try {
    return { ...newProfile(), ...JSON.parse(localStorage.getItem("profile") ?? "{}") };
  } catch {
    return newProfile();
  }
}

export function saveProfile(profile: Profile) {
  try {
    localStorage.setItem("profile", JSON.stringify(profile));
  } catch {}
}

export function looks(): { cloth: Cloth; finish: Finish } {
  const { cloth, finish } = loadProfile();
  return { cloth: cloths.find(({ id }) => id === cloth) ?? cloths[0], finish: finishes.find(({ id }) => id === finish) ?? finishes[0] };
}
