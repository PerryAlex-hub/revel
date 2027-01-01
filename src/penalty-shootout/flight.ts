export type Spot = { x: number; y: number };
export type Shot = Spot & { curve: number; power: number };
export type Dive = Spot & { when: number; from: number };
export type Ending = "goal" | "saved" | "post" | "wide";
export type Flight = { steps: [number, number, number][]; meets: number; caught: boolean };

export const half = 3.66;
export const bar = 2.44;
export const far = -11;
export const depth = 1.9;
export const ballSize = 0.11;
export const perSecond = 60;
const post = 0.06;

const clamp = (value: unknown, low: number, high: number) => Math.round(Math.max(low, Math.min(high, Number.isFinite(value) ? (value as number) : 0)) * 1000) / 1000;

export const fairShot = ({ x, y, curve, power }: Partial<Shot>): Shot => ({ x: clamp(x, -6, 6), y: clamp(y, ballSize, 4.5), curve: clamp(curve, -1, 1), power: clamp(power, 0, 1) });
export const walks = 2.8;
const stretch = 3;
export function fairDive({ x, y, when, from }: Partial<Dive>): Dive {
  const start = clamp(from, -walks, walks);
  return { x: clamp(x, Math.max(-3.5, start - stretch), Math.min(3.5, start + stretch)), y: clamp(y, 0.3, 2.3), when: clamp(when, 0, 1), from: start };
}
export const diveTo = (angle: number, from = 0): Spot => ({ x: from + stretch * Math.cos(angle), y: 0.5 + 1.6 * Math.max(0, Math.sin(angle)) ** 0.8 - 0.1 * Math.max(0, -Math.sin(angle)) });

export const timeOf = ({ power }: Pick<Shot, "power">) => -far / (15 + 15 * power);
export const spreadOf = ({ curve, power }: Pick<Shot, "curve" | "power">) => 0.1 + power * power * 0.75 + Math.abs(curve) * 0.12;

const chest = 1.15;

export function reached({ x, y, when, from }: Dive, shot: Pick<Shot, "power">): Spot {
  const share = Math.min(1, (timeOf(shot) * (1 - when)) / (0.07 + 0.075 * Math.hypot(x - from, y - chest)));
  return { x: from + (x - from) * share, y: chest + (y - chest) * share };
}

export function gapTo(hands: Spot, { x, y }: Spot, stood = 0): number {
  const from = { x: stood + (hands.x - stood) * 0.35, y: Math.min(hands.y, 0.9) };
  const [dx, dy] = [hands.x - from.x, hands.y - from.y];
  const size = dx * dx + dy * dy;
  const along = size === 0 ? 0 : Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / size));
  return Math.hypot(x - from.x - dx * along, y - from.y - dy * along);
}

export function judge(shot: Shot, dive: Dive): Ending {
  const side = Math.abs(shot.x);
  const edge = post + ballSize;
  const onPost = Math.abs(side - half - post) < edge && shot.y < bar + post * 2;
  const onBar = Math.abs(shot.y - bar - post) < edge && side < half + post * 2;
  if (onPost || onBar) return "post";
  if (side > half || shot.y > bar) return "wide";
  return gapTo(reached(dive, shot), shot, dive.from) < 0.34 + timeOf(shot) * 0.55 ? "saved" : "goal";
}

export function fly(shot: Shot, dive: Dive, ending: Ending): Flight {
  const time = timeOf(shot);
  const meets = Math.round(time * perSecond);
  const lob = 0.12 + (1 - shot.power) * 0.5;
  const steps: Flight["steps"] = [];
  const at = (t: number): [number, number, number] => {
    const arch = 4 * t * (1 - t);
    return [shot.x * t + shot.curve * 1.3 * arch, Math.max(ballSize, ballSize + (shot.y - ballSize) * t + lob * arch), far * t];
  };
  for (let i = 0; i <= meets; i++) steps.push(at(i / meets));
  const hands = reached(dive, shot);
  const caught = ending === "saved" && shot.power < 0.75 && Math.hypot(shot.x - hands.x, shot.y - hands.y) < 0.5;
  if (caught) return { steps, meets, caught };

  const [x, y, z] = at(1);
  const [bx, by] = at(1 - 1 / meets);
  const place = [x, y, z];
  const speed = [(x - bx) * perSecond, (y - by) * perSecond, far / time];
  const side = Math.sign(shot.x) || 1;
  if (ending === "saved") speed.splice(0, 3, side * (2.5 + shot.power * 3.5), 2 + shot.y, 3 + shot.power * 3);
  if (ending === "post") {
    const inside = Math.abs(shot.x) < half + post;
    const high = shot.y > bar - ballSize;
    speed.splice(0, 3, high ? speed[0] * 0.5 : side * (inside ? -5 : 4), high ? (shot.y > bar + post ? 5 : -4) : 1, 7);
  }
  for (let i = 0; i < perSecond * 1.7; i++) {
    speed[1] -= 9.8 / perSecond;
    for (let axis = 0; axis < 3; axis++) place[axis] += speed[axis] / perSecond;
    if (place[1] < ballSize) {
      place[1] = ballSize;
      speed[1] = Math.abs(speed[1]) < 0.7 ? 0 : -speed[1] * 0.55;
      speed[0] *= 0.94;
      speed[2] *= 0.94;
    }
    if (ending === "goal") {
      const back = far - depth + 0.16;
      if (place[2] < back) {
        place[2] = back;
        speed[2] = 1.1;
        speed[0] *= 0.15;
        speed[1] *= 0.15;
      }
      if (Math.abs(place[0]) > half - 0.16) {
        place[0] = Math.sign(place[0]) * (half - 0.16);
        speed[0] *= -0.1;
      }
      if (place[1] > bar - 0.14) {
        place[1] = bar - 0.14;
        speed[1] = Math.min(0, speed[1]);
      }
    } else if (place[2] < -22.2) {
      place[2] = -22.2;
      speed[2] *= -0.3;
    }
    steps.push([place[0], place[1], place[2]]);
  }
  return { steps, meets, caught };
}
