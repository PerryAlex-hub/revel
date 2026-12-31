import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  type Raycaster,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { colours } from "../palette.ts";
import type { Cloth, Finish } from "../profile.ts";
import { Dice, trayRadius } from "../stage/dice.ts";
import { pawnGeometry, tray } from "../stage/pieces.ts";
import { floor, Scenery } from "../stage/scenery.ts";
import { easeInOut, type Stage } from "../stage/stage.ts";
import { shadowTexture, woodTexture } from "../stage/textures.ts";
import { boardTextures } from "./board.ts";
import { cellOf, ladders, snakes } from "./layout.ts";
import type { State, Turn } from "./rules.ts";

const cell = 1.5;
const up = new Vector3(0, 1, 0);
export const seats = [colours[3], colours[0], colours[1], colours[2]];
const skins = [["#2f7d4f", "#e8c14a"], ["#a8352a", "#f0d9a8"], ["#24598f", "#f2b233"], ["#7a3f86", "#f1c7d8"], ["#c4711c", "#3a1f12"]];

const spot = (square: number) => {
  const [x, y] = cellOf(square);
  return new Vector3((x - 4.5) * cell, 0, (y - 4.5) * cell);
};

const ladderCurve = (from: number, to: number) => [spot(from).add(new Vector3(0, 0.12, 0)), spot(to).add(new Vector3(0, 0.42, 0))] as const;

function snakeCurve(from: number, to: number, i: number) {
  const [head, tail] = [spot(from), spot(to)];
  const along = tail.clone().sub(head);
  const side = new Vector3(-along.z, 0, along.x).normalize();
  const waves = Math.max(2, Math.round(along.length() / 3.2));
  const points = Array.from({ length: waves * 4 + 1 }, (_, k) => {
    const t = k / (waves * 4);
    const swing = Math.sin(t * Math.PI * waves * (i % 2 ? 1 : -1)) * 0.46 * Math.min(1, t * 5) * Math.min(1, (1 - t) * 4);
    return head.clone().addScaledVector(along, t).addScaledVector(side, swing).setY(0.2 + (t < 0.12 ? 0.42 * (1 - t / 0.12) ** 2 : 0));
  });
  return new CatmullRomCurve3(points);
}

function snakeGeometry(curve: CatmullRomCurve3, [skin, mark]: string[]) {
  const [parts, round] = [Math.round(curve.getLength() * 9), 14];
  const [base, stripe, belly] = [new Color(skin), new Color(mark), new Color(skin).lerp(new Color("#fff3d6"), 0.6)];
  const [positions, normalsAt, shades, index]: number[][] = [[], [], [], []];
  const length = curve.getLength();
  for (let i = 0; i <= parts; i++) {
    const t = i / parts;
    const at = curve.getPointAt(t);
    const forward = curve.getTangentAt(t);
    const across = new Vector3().crossVectors(up, forward).normalize();
    const rise = new Vector3().crossVectors(forward, across);
    const size = 0.2 * Math.min(1, 0.62 + t * 6) * Math.min(1, (1 - t) * 3.4 + 0.12);
    const diamond = Math.abs(((t * length * 1.35) % 1) - 0.5) * 2;
    for (let k = 0; k <= round; k++) {
      const angle = (k / round) * Math.PI * 2;
      const out = across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(rise, Math.sin(angle));
      positions.push(at.x + out.x * size, at.y + out.y * size, at.z + out.z * size);
      normalsAt.push(out.x, out.y, out.z);
      const top = Math.sin(angle);
      const shade = top < -0.2 ? belly : top > 0.1 && Math.abs(Math.cos(angle)) < 0.95 - diamond * 0.85 ? stripe : base;
      shades.push(shade.r, shade.g, shade.b);
      if (i < parts && k < round) {
        const a = i * (round + 1) + k;
        const b = a + round + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normalsAt, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(shades, 3));
  geometry.setIndex(index);
  return geometry;
}

export class Table {
  readonly dice: Dice;
  readonly scenery: Scenery;
  private readonly stage: Stage;
  private readonly tray: Mesh[];
  private readonly pawns: Mesh[] = [];
  private readonly ring: Mesh;
  private readonly glaze = new MeshStandardMaterial({ roughness: 0.2, envMapIntensity: 1.25 });
  private closeUp = false;
  private portrait = false;

  constructor(stage: Stage) {
    this.stage = stage;
    this.scenery = new Scenery(stage);
    const add = (mesh: Mesh, [x, y, z]: number[]) => {
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      stage.scene.add(mesh);
      return mesh;
    };
    const lie = (mesh: Mesh) => {
      mesh.rotation.x = -Math.PI / 2;
      return mesh;
    };
    const wood = new MeshStandardMaterial({ map: woodTexture(), roughness: 0.42 });
    const shade = add(lie(new Mesh(new PlaneGeometry(20.5, 20.5), new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.85 }))), [0.3, floor + 0.01, 0.4]);
    shade.castShadow = shade.receiveShadow = false;
    add(new Mesh(new RoundedBoxGeometry(16.1, 0.76, 16.1, 3, 0.16), wood), [0, floor + 0.36, 0]);
    const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
    const face = add(lie(new Mesh(new PlaneGeometry(15, 15), new MeshStandardMaterial({ roughness: 0.74, envMapIntensity: 0.4 }))), [0, 0, 0]);
    face.castShadow = false;
    void document.fonts.load('800 100px "Gabarito Variable"', "0123456789").catch(() => {}).then(() => {
      Object.assign(face.material as MeshStandardMaterial, boardTextures(memory <= 3 ? 1536 : 2560), { needsUpdate: true });
      stage.redraw();
    });
    for (const [x, z, width, depth] of [[0, -7.86, 16.3, 0.66], [0, 7.86, 16.3, 0.66], [-7.86, 0, 0.66, 15.2], [7.86, 0, 0.66, 15.2]]) add(new Mesh(new RoundedBoxGeometry(width, 0.72, depth, 3, 0.14), wood), [x, -0.1, z]);
    this.ladders();
    this.snakes();
    this.tray = tray(wood);
    stage.scene.add(...this.tray);
    this.dice = new Dice(stage);
    this.dice.setCount(1);
    const body = pawnGeometry();
    for (const { hex } of seats) {
      const paint = this.glaze.clone();
      paint.color.set(hex);
      const pawn = add(new Mesh(body, paint), [0, 0, 0]);
      pawn.scale.setScalar(1.16);
      this.pawns.push(pawn);
    }
    this.ring = lie(new Mesh(new RingGeometry(0.52, 0.64, 40), new MeshBasicMaterial({ color: "#fff3d6", transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false })));
    stage.scene.add(this.ring);
    stage.onLayout = (portrait) => this.layout(portrait);
  }

  private ladders() {
    const pine = new MeshStandardMaterial({ map: woodTexture(), color: "#ffe2b0", roughness: 0.55, emissive: "#6b4420", emissiveIntensity: 0.35 });
    for (const [from, to] of ladders) {
      const [low, high] = ladderCurve(from, to);
      const along = high.clone().sub(low);
      const length = along.length() + 0.7;
      const turn = new Quaternion().setFromUnitVectors(up, along.clone().normalize());
      const side = new Vector3().crossVectors(along, up).normalize();
      const middle = low.clone().add(high).multiplyScalar(0.5);
      const parts = [-0.3, 0.3].map((shift) => {
        const rail = new CylinderGeometry(0.075, 0.075, length, 10).applyQuaternion(turn);
        const at = middle.clone().addScaledVector(side, shift);
        return rail.translate(at.x, at.y, at.z);
      });
      const across = new Quaternion().setFromUnitVectors(up, side);
      const rungs = Math.round(length / 0.62);
      for (let i = 0; i < rungs; i++) {
        const at = middle.clone().addScaledVector(along.clone().normalize(), ((i + 0.5) / rungs - 0.5) * length);
        parts.push(new CylinderGeometry(0.055, 0.055, 0.62, 8).applyQuaternion(across).translate(at.x, at.y, at.z));
      }
      const ladder = new Mesh(mergeGeometries(parts), pine);
      ladder.castShadow = ladder.receiveShadow = true;
      this.stage.scene.add(ladder);
    }
  }

  private snakes() {
    const scales = new MeshStandardMaterial({ vertexColors: true, roughness: 0.32, envMapIntensity: 1.1 });
    const eye = new MeshStandardMaterial({ color: "#fdf6e0", roughness: 0.1 });
    const pupil = new MeshStandardMaterial({ color: "#120a05", roughness: 0.1 });
    const tongue = new MeshStandardMaterial({ color: "#d3263a", roughness: 0.5 });
    snakes.forEach(([from, to], i) => {
      const curve = snakeCurve(from, to, i);
      const skin = skins[i % skins.length];
      const body = new Mesh(snakeGeometry(curve, skin), scales);
      const head = new Group();
      const part = (geometry: BufferGeometry, material: MeshStandardMaterial, [x, y, z]: number[]) => {
        const mesh = new Mesh(geometry, material);
        mesh.position.set(x, y, z);
        mesh.castShadow = mesh.receiveShadow = true;
        head.add(mesh);
      };
      part(new SphereGeometry(0.29, 24, 16).scale(0.92, 0.66, 1.25), new MeshStandardMaterial({ color: skin[0], roughness: 0.32 }), [0, 0, 0.16]);
      for (const side of [-1, 1]) {
        part(new SphereGeometry(0.088, 14, 10), eye, [side * 0.16, 0.14, 0.27]);
        part(new SphereGeometry(0.048, 10, 8), pupil, [side * 0.182, 0.175, 0.325]);
        part(new CylinderGeometry(0.018, 0.018, 0.2, 6).rotateX(Math.PI / 2).rotateY(side * 0.4), tongue, [side * 0.035, -0.03, 0.62]);
      }
      const start = curve.getPointAt(0);
      const facing = curve.getTangentAt(0).negate().setY(0).normalize();
      head.position.copy(start);
      head.rotation.y = Math.atan2(facing.x, facing.z);
      body.castShadow = body.receiveShadow = true;
      this.stage.scene.add(body, head);
    });
  }

  frameBoard(closeUp: boolean) {
    this.closeUp = closeUp;
    this.layout(this.portrait);
  }

  private layout(portrait: boolean) {
    this.portrait = portrait;
    const [x, z] = portrait ? [0, 12.1] : [12.3, 0];
    for (const mesh of this.tray) mesh.position.set(x, mesh.position.y, z);
    this.dice.centre.set(x, floor + 0.1, z);
    this.dice.place();
    this.scenery.place(portrait ? { lantern: [-5.6, -11.6], plate: [0.2, -11.4], cup: [5.4, -11.5] } : { lantern: [-11.6, -5.5], plate: [-11.4, 0.6], cup: [12.4, -7.2] }, portrait ? 0.5 : -0.4);
    const reach = trayRadius + 0.5;
    this.stage.points = [
      [-8.2, 0, -8.2], [8.2, 0, -8.2], [-9.4, 0, 8.2], [8.2, 0, 8.2], [-6, 1.3, -6.5], [6, 1.3, -6.5],
      ...(portrait && this.closeUp ? [] : portrait ? [[-reach, floor, z + reach], [reach, floor, z + reach]] : [[x + reach, floor, -reach], [x + reach, floor, reach]]),
    ].map(([px, py, pz]) => new Vector3(px, py, pz));
  }

  dress(cloth: Cloth, finish: Finish) {
    for (const { material } of this.pawns) Object.assign(material, { roughness: finish.roughness, metalness: finish.metalness });
    this.scenery.dress(cloth);
  }

  private resting({ places }: State, i: number): Vector3 {
    const square = places[i];
    if (square === 0) return new Vector3(-9.1, floor, 6.6 - i * 1.5);
    const at = spot(square).setY(0.02);
    const sharing = places.flatMap((other, k) => (other === square ? [k] : []));
    if (sharing.length < 2) return at;
    const angle = (sharing.indexOf(i) / sharing.length) * Math.PI * 2 + 0.7;
    return at.add(new Vector3(Math.cos(angle) * 0.36, 0, Math.sin(angle) * 0.36));
  }

  show(state: State) {
    this.pawns.forEach((pawn, i) => {
      pawn.visible = i < state.players.length;
      if (pawn.visible) pawn.position.copy(this.resting(state, i));
    });
    this.point();
    this.stage.redraw(true);
  }

  point(who?: number) {
    this.ring.visible = who !== undefined;
    if (who !== undefined) this.ring.position.copy(this.pawns[who].position).add(new Vector3(0, 0.03, 0));
    this.stage.redraw();
  }

  async walk({ by, path, jump }: Turn, after: State, heard: (kind: "hop" | "climb" | "bite", step: number) => void) {
    this.point();
    const pawn = this.pawns[by];
    const hop = async (goal: Vector3, high: number, time: number) => {
      const start = pawn.position.clone();
      await this.stage.animate(time, (t) => {
        pawn.position.lerpVectors(start, goal, easeInOut(t));
        pawn.position.y += Math.sin(t * Math.PI) * high;
      });
    };
    for (const [i, square] of path.entries()) {
      await hop(spot(square).setY(0.02), 0.6, 190);
      heard("hop", i);
    }
    const stop = path.at(-1)!;
    if (jump !== undefined && jump > stop) {
      heard("climb", 0);
      const [low, high] = ladderCurve(stop, jump);
      await hop(low.clone(), 0.2, 160);
      await this.stage.animate(850, (t) => {
        pawn.position.lerpVectors(low, high, t);
        pawn.position.y += 0.08 + Math.abs(Math.sin(t * Math.PI * 7)) * 0.14;
      });
    } else if (jump !== undefined) {
      heard("bite", 0);
      const i = snakes.findIndex(([from]) => from === stop);
      const curve = snakeCurve(stop, jump, i);
      this.stage.shake(0.25);
      await this.stage.animate(1150, (t) => {
        pawn.position.copy(curve.getPointAt(easeInOut(t)));
        pawn.position.y += 0.16;
        pawn.rotation.y = t * Math.PI * 4;
      });
      pawn.rotation.y = 0;
    }
    const [starts, goals] = [this.pawns.map(({ position }) => position.clone()), after.players.map((_, i) => this.resting(after, i))];
    await this.stage.animate(170, (t) => goals.forEach((goal, i) => this.pawns[i].position.lerpVectors(starts[i], goal, t)));
  }

  cheer(who: number) {
    this.scenery.burst(this.pawns[who].position.clone().setY(1), [seats[who].hex, "#fff3d6", "#f2b233"], 50, 1.2);
  }

  tapsTray(ray: Raycaster) {
    return ray.intersectObjects([...this.tray, this.dice.mesh]).length > 0;
  }
}
