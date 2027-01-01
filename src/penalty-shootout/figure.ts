import { BoxGeometry, CapsuleGeometry, type Color, Euler, Group, LatheGeometry, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, type Texture, Vector2, Vector3 } from "three";

type Triple = [number, number, number];
export type Pose = { at: Triple; lean: Triple; hands: [Triple, Triple]; feet: [Triple, Triple] };
type Limb = { upper: Group; lower: Group; end: Group; long: [number, number] };

const up = new Vector3(0, 1, 0);
const mixed = (a: Triple, b: Triple, t: number) => a.map((from, i) => from + (b[i] - from) * t) as Triple;
export const between = (a: Pose, b: Pose, t: number): Pose => ({
  at: mixed(a.at, b.at, t),
  lean: mixed(a.lean, b.lean, t),
  hands: [mixed(a.hands[0], b.hands[0], t), mixed(a.hands[1], b.hands[1], t)],
  feet: [mixed(a.feet[0], b.feet[0], t), mixed(a.feet[1], b.feet[1], t)],
});

const lathe = (points: [number, number][], round = 18) => new LatheGeometry(points.map(([radius, high]) => new Vector2(radius, high)), round);

export class Figure {
  readonly root = new Group();
  readonly shirt = new MeshStandardMaterial({ roughness: 0.82 });
  private readonly cloth = new MeshStandardMaterial({ roughness: 0.85 });
  private readonly sock = new MeshStandardMaterial({ roughness: 0.9 });
  private readonly torso = new Group();
  private readonly arms: Limb[];
  private readonly legs: Limb[];
  private gloves: Group[] = [];

  constructor(tone: string) {
    const skin = new MeshStandardMaterial({ color: tone, roughness: 0.55 });
    const hair = new MeshStandardMaterial({ color: "#14100e", roughness: 1 });
    const boot = new MeshStandardMaterial({ color: "#f2f2f2", roughness: 0.35 });
    const glove = new MeshStandardMaterial({ color: "#f4f6f8", roughness: 0.6 });
    const palm = new MeshStandardMaterial({ color: "#f2b233", roughness: 0.7 });
    const add = (to: Group, mesh: Mesh) => {
      mesh.castShadow = true;
      to.add(mesh);
      return mesh;
    };
    const chest = add(this.torso, new Mesh(lathe([[0, -0.06], [0.15, -0.05], [0.158, 0.05], [0.15, 0.18], [0.172, 0.32], [0.19, 0.42], [0.185, 0.49], [0.13, 0.545], [0.062, 0.575], [0.055, 0.56]], 28), this.shirt));
    chest.scale.z = 0.64;
    const shoulders = add(this.torso, new Mesh(new CapsuleGeometry(0.075, 0.27, 6, 14), this.shirt));
    shoulders.rotation.z = Math.PI / 2;
    shoulders.position.y = 0.475;
    const hips = add(this.torso, new Mesh(new SphereGeometry(0.165, 20, 14), this.cloth));
    hips.scale.set(1, 0.72, 0.74);
    hips.position.y = -0.04;
    const head = new Group();
    head.position.set(0, 0.72, 0.015);
    this.torso.add(head);
    const neck = add(this.torso, new Mesh(lathe([[0.058, 0], [0.05, 0.06], [0.055, 0.13]]), skin));
    neck.position.y = 0.54;
    const skull = add(head, new Mesh(new SphereGeometry(0.1, 24, 18), skin));
    skull.scale.set(0.9, 1.16, 1.02);
    const jaw = add(head, new Mesh(new SphereGeometry(0.072, 18, 12), skin));
    jaw.scale.set(0.92, 0.8, 1);
    jaw.position.set(0, -0.062, 0.022);
    const cap = add(head, new Mesh(new SphereGeometry(0.105, 24, 14, 0, Math.PI * 2, 0, 1.45), hair));
    cap.scale.set(0.92, 1.12, 1.03);
    cap.position.set(0, 0.012, -0.012);
    cap.rotation.x = -0.28;
    const nose = add(head, new Mesh(new SphereGeometry(0.016, 8, 8), skin));
    nose.scale.set(0.9, 1.3, 1);
    nose.position.set(0, -0.012, 0.106);
    const white = new MeshStandardMaterial({ color: "#f7f4ee", roughness: 0.3 });
    for (const side of [-1, 1]) {
      const ear = add(head, new Mesh(new SphereGeometry(0.022, 8, 8), skin));
      ear.scale.set(0.5, 1.2, 0.9);
      ear.position.set(side * 0.091, -0.008, 0);
      const eye = add(head, new Mesh(new SphereGeometry(0.0125, 10, 8), white));
      eye.position.set(side * 0.034, 0.017, 0.088);
      const pupil = add(head, new Mesh(new SphereGeometry(0.0075, 8, 8), hair));
      pupil.position.set(side * 0.034, 0.016, 0.0965);
      const brow = add(head, new Mesh(new CapsuleGeometry(0.004, 0.026, 3, 6), hair));
      brow.rotation.z = Math.PI / 2;
      brow.position.set(side * 0.034, 0.04, 0.094);
    }

    const limb = (upper: Mesh[], lower: Mesh[], end: Mesh[], long: [number, number]): Limb => {
      const group = (meshes: Mesh[]) => {
        const made = new Group();
        for (const mesh of meshes) add(made, mesh);
        this.root.add(made);
        return made;
      };
      return { upper: group(upper), lower: group(lower), end: group(end), long };
    };
    this.arms = [-1, 1].map((side) => {
      const back = new Mesh(new BoxGeometry(0.085, 0.1, 0.035, 2, 2, 2), glove);
      back.position.y = 0.045;
      const inner = new Mesh(new BoxGeometry(0.075, 0.09, 0.012), palm);
      inner.position.set(0, 0.045, 0.021);
      const fingers = [-1.5, -0.5, 0.5, 1.5].map((i) => {
        const finger = new Mesh(new CapsuleGeometry(0.0115, 0.06, 4, 8), glove);
        finger.position.set(i * 0.022, 0.125 - Math.abs(i) * 0.006, 0.004);
        finger.rotation.z = -i * 0.07;
        return finger;
      });
      const thumb = new Mesh(new CapsuleGeometry(0.013, 0.04, 4, 8), glove);
      thumb.position.set(-side * 0.056, 0.055, 0.01);
      thumb.rotation.z = side * 0.7;
      const made = limb(
        [new Mesh(lathe([[0, -0.03], [0.05, -0.02], [0.052, 0.06], [0.044, 0.18], [0.037, 0.29], [0, 0.31]]), skin), new Mesh(lathe([[0.058, -0.06], [0.07, 0], [0.072, 0.08], [0.066, 0.19], [0.058, 0.19]]), this.shirt)],
        [new Mesh(lathe([[0, -0.03], [0.037, -0.01], [0.043, 0.07], [0.034, 0.2], [0.026, 0.27], [0, 0.28]]), skin)],
        [back, inner, ...fingers, thumb],
        [0.29, 0.27],
      );
      this.gloves.push(made.end);
      return made;
    });
    this.legs = [-1, 1].map(() => {
      const shoe = new Mesh(new CapsuleGeometry(0.045, 0.15, 6, 14), boot);
      shoe.rotation.x = Math.PI / 2;
      shoe.scale.set(0.95, 1, 0.9);
      shoe.position.set(0, -0.035, 0.06);
      const ankle = new Mesh(new SphereGeometry(0.046, 12, 10), boot);
      return limb(
        [new Mesh(lathe([[0, -0.05], [0.088, -0.02], [0.092, 0.08], [0.078, 0.24], [0.058, 0.42], [0, 0.47]]), skin), new Mesh(lathe([[0.1, -0.07], [0.112, 0], [0.114, 0.12], [0.112, 0.27], [0.1, 0.27]]), this.cloth)],
        [new Mesh(lathe([[0, -0.05], [0.056, -0.01], [0.056, 0.04], [0.05, 0.06]]), skin), new Mesh(lathe([[0.051, 0.05], [0.064, 0.13], [0.06, 0.22], [0.044, 0.34], [0.04, 0.43], [0, 0.44]]), this.sock)],
        [shoe, ankle],
        [0.44, 0.43],
      );
    });
    this.root.add(this.torso);
  }

  wear(shirt: Texture, colour: Color, gloved: boolean) {
    this.shirt.map?.dispose();
    this.shirt.map = shirt;
    this.shirt.needsUpdate = true;
    this.cloth.color.copy(colour).multiplyScalar(0.55);
    this.sock.color.copy(colour);
    for (const hand of this.gloves) hand.scale.setScalar(gloved ? 1.25 : 0.8);
  }

  pose({ at, lean, hands, feet }: Pose) {
    const turn = new Quaternion().setFromEuler(new Euler(...lean, "ZXY"));
    const place = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(turn).add(this.torso.position);
    this.torso.position.set(...at);
    this.torso.quaternion.copy(turn);
    this.arms.forEach((arm, i) => {
      const side = i === 0 ? -1 : 1;
      this.bend(arm, place(side * 0.2, 0.47, 0), new Vector3(...hands[i]), new Vector3(side * 0.7, -0.5, -0.6).applyQuaternion(turn), new Vector3(0, 0, 1));
    });
    this.legs.forEach((leg, i) => {
      const side = i === 0 ? -1 : 1;
      this.bend(leg, place(side * 0.095, -0.06, 0), new Vector3(...feet[i]), new Vector3(side * 0.25, 0, 1).applyQuaternion(turn), undefined);
    });
  }

  private bend({ upper, lower, end, long: [a, b] }: Limb, from: Vector3, to: Vector3, towards: Vector3, flat?: Vector3) {
    const way = to.clone().sub(from);
    const far = Math.max(0.12, Math.min(a + b - 0.004, way.length()));
    way.normalize();
    const along = (a * a - b * b + far * far) / (2 * far);
    const out = Math.sqrt(Math.max(0, a * a - along * along));
    const side = towards.clone().addScaledVector(way, -towards.dot(way)).normalize();
    const joint = from.clone().addScaledVector(way, along).addScaledVector(side, out);
    const tip = from.clone().addScaledVector(way, far);
    upper.position.copy(from);
    upper.quaternion.setFromUnitVectors(up, joint.clone().sub(from).normalize());
    const down = tip.clone().sub(joint).normalize();
    lower.position.copy(joint);
    lower.quaternion.setFromUnitVectors(up, down);
    end.position.copy(tip);
    if (flat) end.quaternion.copy(lower.quaternion);
    else end.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), down).slerp(new Quaternion(), 0.45);
  }
}

export const ready = (bob = 0): Pose => ({ at: [0, 0.79 + bob * 0.05, -0.03], lean: [0.34, 0, 0], hands: [[-0.5, 0.86 + bob * 0.06, 0.36], [0.5, 0.86 + bob * 0.06, 0.36]], feet: [[-0.3, 0.08 + Math.max(0, bob) * 0.03, 0], [0.3, 0.08 + Math.max(0, bob) * 0.03, 0]] });
export const stand: Pose = { at: [0, 0.93, 0], lean: [0.04, 0, 0], hands: [[-0.3, 0.86, 0.06], [0.3, 0.86, 0.06]], feet: [[-0.14, 0.08, 0], [0.14, 0.08, 0]] };
export const cheer: Pose = { at: [0, 0.99, 0], lean: [-0.12, 0, 0], hands: [[-0.48, 1.9, 0.08], [0.48, 1.9, 0.08]], feet: [[-0.2, 0.12, 0], [0.2, 0.12, 0]] };
export const sorry: Pose = { at: [0, 0.9, 0], lean: [0.32, 0, 0], hands: [[-0.13, 1.66, 0.12], [0.13, 1.66, 0.12]], feet: [[-0.16, 0.08, 0], [0.16, 0.08, 0]] };
export const held: Pose = { at: [0, 0.93, 0], lean: [0.05, 0, 0], hands: [[-0.13, 1.2, 0.3], [0.13, 1.2, 0.3]], feet: [[-0.17, 0.08, 0], [0.17, 0.08, 0]] };
export const moved = ({ at, lean, hands, feet }: Pose, x: number): Pose => {
  const shift = ([from, y, z]: Triple): Triple => [from + x, y, z];
  return { at: shift(at), lean, hands: [shift(hands[0]), shift(hands[1])], feet: [shift(feet[0]), shift(feet[1])] };
};
export const swingBack: Pose = { at: [0, 0.86, 0], lean: [0.1, 0.3, 0], hands: [[-0.62, 1.25, 0.2], [0.5, 1, -0.3]], feet: [[-0.14, 0.08, 0.06], [0.16, 0.5, -0.5]] };
export const swingThrough: Pose = { at: [0, 0.9, 0.12], lean: [0.14, -0.35, 0], hands: [[-0.5, 1.1, -0.35], [0.45, 1.25, 0.35]], feet: [[-0.14, 0.1, 0.02], [0.02, 0.62, 0.74]] };

export function run(step: number): Pose {
  const swing = Math.sin(step);
  const lift = Math.cos(step);
  return {
    at: [0, 0.89 + Math.abs(lift) * 0.04, 0],
    lean: [0.2, swing * 0.16, 0],
    hands: [[-0.3, 1.06 + swing * 0.12, -swing * 0.3 + 0.1], [0.3, 1.06 - swing * 0.12, swing * 0.3 + 0.1]],
    feet: [[-0.1, 0.1 + Math.max(0, lift) * 0.28, swing * 0.42], [0.1, 0.1 + Math.max(0, -lift) * 0.28, -swing * 0.42]],
  };
}

export function reach(x: number, y: number): Pose {
  const side = Math.sign(x) || 1;
  const wide = Math.abs(x);
  if (wide < 0.75) {
    const tall = Math.max(0.62, Math.min(1.1, 0.93 + (y - 1.6) * 0.75));
    const low = Math.max(0, 0.93 - tall);
    return { at: [x * 0.6, tall, 0.05], lean: [low * 1.6, 0, -x * 0.25], hands: [[x - 0.1, y, 0.34], [x + 0.1, y, 0.34]], feet: [[x * 0.5 - 0.26, 0.08 + Math.max(0, tall - 0.95), 0], [x * 0.5 + 0.26, 0.08 + Math.max(0, tall - 0.95), 0]] };
  }
  const [dx, dy] = [wide - 0.25, y - 0.15];
  const long = Math.hypot(dx, dy);
  const [ax, ay] = [dx / long, dy / long];
  const body = Math.min(1.08, long * 0.58);
  const at: Triple = [side * (wide - ax * body), Math.max(0.24, y - ay * body), 0.05];
  const leg = (bend: number): Triple => [at[0] - side * (ax * 0.8 - ay * bend), Math.max(0.08, at[1] - ay * 0.8 - ax * bend), -0.05];
  const over = ay * 0.09;
  return { at, lean: [0.06, 0, -side * Math.atan2(ax, ay)], hands: [[x - over, y + ax * 0.09, 0.12], [x + over, y - ax * 0.09, 0.12]], feet: side > 0 ? [leg(0.24), leg(-0.02)] : [leg(-0.02), leg(0.24)] };
}

export const landed = (x: number): Pose => (Math.abs(x) < 0.75 ? ready() : (({ at, ...rest }) => ({ ...rest, at: [at[0], 0.2, 0.05] as Triple }))(reach(x, 0.24)));
