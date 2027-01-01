import { Euler, Quaternion, Vector3 } from "three";
import type { Spot } from "./flight.ts";
import type { Pose, Two } from "./rig.ts";

type Triple = [number, number, number];
type Sketch = { at: Triple; lean?: Triple; hands: Two<Triple>; feet: Two<Triple>; elbows?: Two<Triple>; knees?: Two<Triple>; soles?: Two<Triple>; look?: Triple };

const turn = ([x, y, z]: Triple) => new Quaternion().setFromEuler(new Euler(x, y, z, "ZXY"));
const pair = <T>([left, right]: Two<Triple>, make: (one: Triple) => T): Two<T> => [make(left), make(right)];

function pose({ at, lean = [0, 0, 0], hands, feet, elbows = [[0.55, -0.45, -0.7], [-0.55, -0.45, -0.7]], knees = [[0.3, 0, 1], [-0.3, 0, 1]], soles = [[0, 0.22, 0], [0, -0.22, 0]], look = [lean[0] * 0.15, 0, lean[2] * 0.5] }: Sketch): Pose {
  const chest = turn(lean);
  const place = (one: Triple) => new Vector3(...one);
  const inBody = (one: Triple) => place(one).applyQuaternion(turn([0, 0, lean[2]])).normalize();
  return {
    at: place(at),
    hips: turn([lean[0] * 0.55, lean[1] * 0.4, lean[2]]),
    chest,
    head: turn(look),
    hands: pair(hands, place),
    elbows: pair(elbows, inBody),
    feet: pair(feet, place),
    knees: pair(knees, inBody),
    soles: pair(soles, turn),
  };
}

const raised: Two<Triple> = [[1, -0.1, -0.35], [-1, -0.1, -0.35]];

export const ready = (bob = 0, sway = 0): Pose =>
  pose({
    at: [sway * 0.06, 0.82 + bob * 0.035, -0.08],
    lean: [0.5, 0, 0],
    hands: [[0.44 + sway * 0.05, 0.98 + bob * 0.05, 0.42], [-0.44 + sway * 0.05, 0.98 + bob * 0.05, 0.42]],
    elbows: [[0.8, -0.3, -0.5], [-0.8, -0.3, -0.5]],
    feet: [[0.3, 0.085 + Math.max(0, bob) * 0.02, 0], [-0.3, 0.085 + Math.max(0, bob) * 0.02, 0]],
  });

export const shuffle = (stride: number, way: number): Pose => {
  const [wide, lift] = [Math.sin(stride), Math.cos(stride) * way];
  return pose({
    at: [0, 0.84 + Math.abs(wide) * 0.03, -0.06],
    lean: [0.42, 0, -way * 0.07],
    hands: [[0.46, 1.02, 0.38], [-0.46, 1.02, 0.38]],
    elbows: [[0.8, -0.3, -0.5], [-0.8, -0.3, -0.5]],
    feet: [[0.25 + wide * 0.13, 0.085 + Math.max(0, lift) * 0.09, 0], [-0.25 - wide * 0.13, 0.085 + Math.max(0, -lift) * 0.09, 0]],
  });
};

export const spring = (x: number): Pose =>
  pose({
    at: [x * 0.16, 0.7, -0.02],
    lean: [0.55, 0, -x * 0.14],
    hands: [[0.4 + x * 0.18, 0.8, 0.4], [-0.4 + x * 0.18, 0.8, 0.4]],
    feet: [[0.32, 0.085, 0], [-0.32, 0.085, 0]],
  });

export const cheer = (t: number): Pose => {
  const up = Math.abs(Math.sin(t * 8.5)) * 0.2;
  const pump = Math.sin(t * 17) * 0.05;
  return pose({
    at: [0, 0.95 + up, 0],
    lean: [-0.14, 0, 0],
    hands: [[0.36, 1.93 + up + pump, 0.14], [-0.36, 1.93 + up + pump, 0.14]],
    elbows: raised,
    feet: [[0.17, 0.1 + up * 1.1, -up * 0.5], [-0.17, 0.1 + up * 1.1, -up * 0.9]],
    look: [-0.28, 0, 0],
  });
};

export const sorry = (t: number): Pose =>
  pose({
    at: [0, 0.93, 0],
    lean: [0.14 + Math.min(0.14, t * 0.2), Math.sin(t * 2.4) * 0.08, 0],
    hands: [[0.15, 1.68, 0.06], [-0.15, 1.68, 0.06]],
    elbows: [[1, 0.1, 0.25], [-1, 0.1, 0.25]],
    feet: [[0.17, 0.085, 0], [-0.17, 0.085, 0.05]],
    look: [0.42, Math.sin(t * 2.4) * 0.16, 0],
  });

export const held = (): Pose =>
  pose({ at: [0, 0.95, 0], lean: [0.08, 0, 0], hands: [[0.15, 1.14, 0.3], [-0.15, 1.14, 0.3]], elbows: [[0.9, -0.5, -0.3], [-0.9, -0.5, -0.3]], feet: [[0.18, 0.085, 0], [-0.18, 0.085, 0]], look: [0.1, 0, 0] });

export const beaten = (): Pose =>
  pose({ at: [0, 0.78, -0.06], lean: [0.75, 0, 0], hands: [[0.24, 0.62, 0.3], [-0.24, 0.62, 0.3]], elbows: [[0.8, 0.2, -0.5], [-0.8, 0.2, -0.5]], feet: [[0.26, 0.085, 0], [-0.26, 0.085, 0]], look: [0.7, 0, 0] });

export function reach({ x, y }: Spot, low = false): Pose {
  const side = Math.sign(x) || 1;
  const wide = Math.abs(x);
  const front = 0.3;
  if (wide < 0.7) {
    const jump = Math.max(0, y - 1.95);
    const tall = Math.min(0.95, 0.5 + Math.max(0, y - 0.35) * 0.36) + jump;
    const bent = Math.max(0, 0.95 - tall);
    return pose({
      at: [x * 0.65, tall, -bent * 0.5],
      lean: [bent * 1.9, 0, -x * 0.3],
      hands: [[x + 0.11, y - 0.06, front + bent * 0.25], [x - 0.11, y - 0.06, front + bent * 0.25]],
      elbows: y > 1.45 ? raised : [[1, -0.3, -0.3], [-1, -0.3, -0.3]],
      feet: [[x * 0.5 + 0.25, 0.085 + jump, 0], [x * 0.5 - 0.25, 0.085 + jump, 0]],
      look: [(1.5 - y) * 0.45, 0, 0],
    });
  }
  const aim = Math.atan2(Math.max(0.12, y - 0.3), wide - 0.45);
  const [ax, ay] = [Math.cos(aim), Math.sin(aim)];
  const long = Math.min(1.06, Math.hypot(wide, Math.max(0, y - 0.1)) * 0.62);
  const at: Triple = [side * (wide - ax * long), Math.max(low ? 0.17 : 0.3, y - ay * long), 0];
  const roll = -side * Math.atan2(ax, ay);
  const leg = (bend: number, back: number): Triple => [at[0] - side * (ax * back + ay * bend), Math.max(0.1, at[1] - ay * back + ax * bend), -0.12];
  const over = ay * 0.1;
  const [lead, trail] = [leg(0.34, 0.6), leg(-0.04, 0.86)];
  const hands: Two<Triple> = [[x - ax * side * 0.08 + over, y - ay * 0.08 - side * ax * 0.1, front * 0.6], [x - ax * side * 0.08 - over, y - ay * 0.08 + side * ax * 0.1, front * 0.6]];
  const knees: Two<Triple> = [[0.35, 0.2, 1], [-0.35, 0.2, 1]];
  const foot: Triple = [0.7, 0, roll];
  return pose({ at, lean: [0.1, 0, roll], hands, elbows: raised, feet: side > 0 ? [trail, lead] : [lead, trail], knees, soles: [foot, foot], look: [0, 0, roll * 0.75] });
}

export const landed = ({ x, y }: Spot): Pose => (Math.abs(x) < 0.7 ? reach({ x, y: Math.min(y, 1.2) }) : reach({ x, y: 0.2 }, true));
