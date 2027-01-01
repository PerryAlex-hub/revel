import { type Bone, MathUtils, Matrix4, Quaternion, Vector3 } from "three";

export type Two<T> = [left: T, right: T];
export type Pose = {
  at: Vector3;
  hips: Quaternion;
  chest: Quaternion;
  head: Quaternion;
  hands: Two<Vector3>;
  elbows: Two<Vector3>;
  feet: Two<Vector3>;
  knees: Two<Vector3>;
  soles: Two<Quaternion>;
};

const both = <A, B>([left, right]: Two<A>, change: (one: A, i: number) => B): Two<B> => [change(left, 0), change(right, 1)];
const facing = (way: Vector3, towards: Vector3) => {
  const side = new Vector3().crossVectors(way, towards).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(side, way, new Vector3().crossVectors(side, way)));
};

export function between(a: Pose, b: Pose, t: number): Pose {
  const place = (from: Vector3, to: Vector3) => from.clone().lerp(to, t);
  const turn = (from: Quaternion, to: Quaternion) => from.clone().slerp(to, t);
  return {
    at: place(a.at, b.at),
    hips: turn(a.hips, b.hips),
    chest: turn(a.chest, b.chest),
    head: turn(a.head, b.head),
    hands: both(a.hands, (from, i) => place(from, b.hands[i])),
    elbows: both(a.elbows, (from, i) => place(from, b.elbows[i])),
    feet: both(a.feet, (from, i) => place(from, b.feet[i])),
    knees: both(a.knees, (from, i) => place(from, b.knees[i])),
    soles: both(a.soles, (from, i) => turn(from, b.soles[i])),
  };
}

export function moved(pose: Pose, x: number, y = 0, z = 0): Pose {
  const by = new Vector3(x, y, z);
  return { ...pose, at: pose.at.clone().add(by), hands: both(pose.hands, (at) => at.clone().add(by)), feet: both(pose.feet, (at) => at.clone().add(by)) };
}

export type Moves = { rate: number; hit: number; wide: number; values: number[] };

export function readMoves({ wide, values }: Moves): Pose[] {
  return Array.from({ length: values.length / wide }, (_, frame) => {
    let at = frame * wide;
    const take = () => values[at++] / 1000;
    const place = () => new Vector3(take(), take(), take());
    const turn = () => new Quaternion(take(), take(), take(), take()).normalize();
    const [middle, hips, chest, head] = [place(), turn(), turn(), turn()];
    const arms = [0, 1].map(() => ({ hand: place(), elbow: place() }));
    const legs = [0, 1].map(() => ({ foot: place(), knee: place(), sole: turn() }));
    return {
      at: middle,
      hips,
      chest,
      head,
      hands: [arms[0].hand, arms[1].hand],
      elbows: [arms[0].elbow, arms[1].elbow],
      feet: [legs[0].foot, legs[1].foot],
      knees: [legs[0].knee, legs[1].knee],
      soles: [legs[0].sole, legs[1].sole],
    };
  });
}

type Limb = { upper: string; lower: string; end: string; long: Two<number>; rest: Two<Quaternion> };

export class Rig {
  readonly grips: Two<Vector3> = [new Vector3(), new Vector3()];
  private readonly bones: Map<string, Bone>;
  private readonly offsets = new Map<string, Vector3>();
  private readonly turned = new Map<string, Quaternion>();
  private readonly placed = new Map<string, Vector3>();
  private readonly arms: Two<Limb>;
  private readonly legs: Two<Limb>;
  private readonly size: number;

  constructor(bones: Bone[]) {
    this.bones = new Map(bones.map((bone) => [bone.name, bone]));
    for (const bone of bones) this.offsets.set(bone.name, bone.position.clone());
    const limb = (upper: string, lower: string, end: string, towards: Vector3): Limb => {
      const [a, b] = [this.offsets.get(lower)!, this.offsets.get(end)!];
      return { upper, lower, end, long: [a.length(), b.length()], rest: [facing(a.clone().normalize(), towards).invert(), facing(b.clone().normalize(), towards).invert()] };
    };
    this.arms = both(["L", "R"], (side) => limb(`arm${side}`, `fore${side}`, `hand${side}`, new Vector3(0, 0, -1)));
    this.legs = both(["L", "R"], (side) => limb(`thigh${side}`, `shin${side}`, `foot${side}`, new Vector3(0, 0, 1)));
    this.size = (this.legs[0].long[0] + this.legs[0].long[1]) / 0.937;
  }

  private turn(name: string, parent: string | undefined, world: Quaternion) {
    const bone = this.bones.get(name)!;
    this.turned.set(name, world);
    if (parent) {
      bone.quaternion.copy(this.turned.get(parent)!).invert().multiply(world);
      this.placed.set(name, this.offsets.get(name)!.clone().applyQuaternion(this.turned.get(parent)!).add(this.placed.get(parent)!));
    } else bone.quaternion.copy(world);
  }

  apply({ at, hips, chest, head, hands, elbows, feet, knees, soles }: Pose) {
    const middle = at.clone();
    middle.y *= this.size;
    this.bones.get("hips")!.position.copy(middle);
    this.placed.set("hips", middle);
    this.turn("hips", undefined, hips.clone());
    this.turn("spine", "hips", hips.clone().slerp(chest, 0.5));
    this.turn("chest", "spine", chest.clone());
    this.turn("neck", "chest", chest.clone().slerp(head, 0.45));
    this.turn("head", "neck", head.clone());
    both(this.arms, (arm, i) => {
      const side = i === 0 ? "L" : "R";
      const shoulder = `shoulder${side}`;
      this.turn(shoulder, "chest", chest.clone());
      const from = this.offsets.get(arm.upper)!.clone().applyQuaternion(chest).add(this.placed.get(shoulder)!);
      const way = hands[i].clone().sub(from).normalize().applyQuaternion(chest.clone().invert());
      const lift = MathUtils.clamp(way.y + 0.2, -0.24, 1) * 0.5;
      this.turn(shoulder, "chest", chest.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), i === 0 ? lift : -lift)));
      this.turn(arm.end, arm.lower, this.bend(arm, shoulder, hands[i], elbows[i]).clone());
      const wrist = this.placed.get(arm.end)!;
      this.grips[i].copy(wrist).sub(this.placed.get(arm.lower)!).setLength(0.085).add(wrist);
    });
    both(this.legs, (leg, i) => {
      this.bend(leg, "hips", feet[i], knees[i]);
      this.turn(leg.end, leg.lower, soles[i].clone());
    });
  }

  private bend({ upper, lower, long: [a, b], rest }: Limb, parent: string, to: Vector3, towards: Vector3): Quaternion {
    const from = this.offsets.get(upper)!.clone().applyQuaternion(this.turned.get(parent)!).add(this.placed.get(parent)!);
    const way = to.clone().sub(from);
    const far = MathUtils.clamp(way.length(), Math.abs(a - b) + 0.02, (a + b) * 0.998);
    way.normalize();
    const along = (a * a - b * b + far * far) / (2 * far);
    const side = towards.clone().addScaledVector(way, -towards.dot(way)).normalize();
    const joint = way.clone().multiplyScalar(along).addScaledVector(side, Math.sqrt(Math.max(0, a * a - along * along)));
    const fore = way.multiplyScalar(far).sub(joint).normalize();
    this.turn(upper, parent, facing(joint.normalize(), side).multiply(rest[0]));
    const turned = facing(fore, side).multiply(rest[1]);
    this.turn(lower, upper, turned);
    return turned;
  }
}
