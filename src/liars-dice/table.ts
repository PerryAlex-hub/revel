import {
  CylinderGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { colours } from "../palette.ts";
import type { Cloth, Finish } from "../profile.ts";
import { axes, diceGeometry, faces } from "../stage/dice.ts";
import { floor, Scenery } from "../stage/scenery.ts";
import { calm, easeInOut, easeOut, type Stage } from "../stage/stage.ts";
import { canvas, diceTextures, shadowTexture, texture, woodTexture } from "../stage/textures.ts";
import { width } from "../stage/throw.ts";
import { type Bid, type Called, hidden, matches, type State } from "./rules.ts";

export const seats = [colours[3], colours[0], colours[1], colours[2]];
const font = '"Gabarito Variable", system-ui, sans-serif';
const most = 20;
const pipsOf: Record<number, number[][]> = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
type Die = { seat: number; position: Vector3; turn: Quaternion; scale: number };
type Cup = { group: Group; home: Vector3; band: MeshStandardMaterial; mat: Mesh; open: boolean };

const layoutOf: Record<number, [x: number, z: number][]> = {
  2: [[0, 6.2], [0, -6.4]],
  3: [[0, 6.2], [-5.6, -5.4], [5.6, -5.4]],
  4: [[0, 6.2], [-7.2, -2.6], [0, -7.2], [7.2, -2.6]],
};
const clusters: Record<number, [x: number, z: number][]> = {
  1: [[0, 0]],
  2: [[-0.75, 0.1], [0.75, -0.1]],
  3: [[-0.8, 0.55], [0.8, 0.5], [0, -0.85]],
  4: [[-0.8, 0.8], [0.8, 0.75], [-0.75, -0.8], [0.8, -0.8]],
  5: [[0, 0.02], [-1.12, 0.72], [1.1, 0.8], [-0.72, -1.12], [0.8, -1.05]],
};

function cupGeometry() {
  const outline = [[2.35, 0], [2.42, 0.06], [2.38, 0.3], [2.22, 1.6], [2.02, 3.1], [1.9, 3.42], [1.6, 3.56], [0, 3.56], [0, 3.36], [1.5, 3.36], [1.8, 3.1], [2.06, 1.6], [2.22, 0.1], [2.35, 0]];
  return new LatheGeometry(outline.map(([x, y]) => new Vector2(x, y)), 56);
}

export class Table {
  readonly scenery: Scenery;
  private readonly stage: Stage;
  private readonly cups: Cup[] = [];
  private readonly mesh: InstancedMesh;
  private readonly rings: InstancedMesh;
  private readonly dice: Die[] = [];
  private readonly board = canvas(768, () => {});
  private readonly boardMap = texture(this.board);
  private readonly slate = new Group();
  private readonly leather = new MeshStandardMaterial({ color: "#5b2a18", roughness: 0.5, envMapIntensity: 0.9 });
  private readonly lit = new Set<number>();
  private count = 2;
  private front = 0;
  private portrait = false;

  constructor(stage: Stage) {
    this.stage = stage;
    this.scenery = new Scenery(stage);
    const wood = new MeshStandardMaterial({ map: woodTexture(), roughness: 0.42 });
    const brass = new MeshStandardMaterial({ color: "#c08a35", roughness: 0.28, metalness: 0.9, envMapIntensity: 1.7 });
    const shape = cupGeometry();
    for (let i = 0; i < 4; i++) {
      const group = new Group();
      const band = new MeshStandardMaterial({ color: seats[i].hex, roughness: 0.45 });
      const body = new Mesh(shape, this.leather);
      const stripe = new Mesh(new CylinderGeometry(2.21, 2.3, 0.62, 56, 1, true), band);
      stripe.position.y = 1.55;
      const rim = new Mesh(new TorusGeometry(2.36, 0.09, 10, 56).rotateX(Math.PI / 2), brass);
      rim.position.y = 0.09;
      const cap = new Mesh(new TorusGeometry(1.2, 0.06, 8, 48).rotateX(Math.PI / 2), brass);
      cap.position.y = 3.56;
      for (const mesh of [body, stripe, rim, cap]) mesh.castShadow = mesh.receiveShadow = true;
      group.add(body, stripe, rim, cap);
      const mat = new Mesh(new CylinderGeometry(3, 3.05, 0.14, 56), new MeshStandardMaterial({ color: "#3a1c12", roughness: 0.95 }));
      mat.receiveShadow = mat.castShadow = true;
      const trim = new Mesh(new RingGeometry(2.72, 2.86, 64), new MeshStandardMaterial({ color: seats[i].hex, roughness: 0.8 }));
      trim.rotation.x = -Math.PI / 2;
      trim.position.y = 0.075;
      mat.add(trim);
      stage.scene.add(group, mat);
      this.cups.push({ group, home: new Vector3(), band, mat, open: false });
    }
    const frame = new Mesh(new RoundedBoxGeometry(6.6, 0.42, 3.5, 3, 0.14), wood);
    const face = new Mesh(new PlaneGeometry(6, 2.9), new MeshStandardMaterial({ map: this.boardMap, roughness: 0.9, envMapIntensity: 0.3 }));
    face.rotation.x = -Math.PI / 2;
    face.position.y = 0.215;
    frame.castShadow = frame.receiveShadow = face.receiveShadow = true;
    const shade = new Mesh(new PlaneGeometry(8.6, 5.4), new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.8 }));
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = -0.2;
    this.slate.add(frame, face, shade);
    this.slate.position.y = floor + 0.21;
    stage.scene.add(this.slate);
    this.mesh = new InstancedMesh(diceGeometry(), new MeshStandardMaterial({ ...diceTextures(faces), roughness: 0.24 }), most);
    this.rings = new InstancedMesh(new RingGeometry(0.98, 1.12, 36).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#ffd36b", transparent: true, depthWrite: false, toneMapped: false }), most);
    for (const mesh of [this.mesh, this.rings]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      stage.scene.add(mesh);
    }
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    void document.fonts.load(`800 100px ${font}`, "0123456789").catch(() => {}).then(() => this.write());
    stage.onLayout = (portrait, shape) => this.layout(portrait || shape < 1.1);
  }

  private layout(portrait: boolean) {
    this.portrait = portrait;
    this.scenery.place(portrait ? { lantern: [-6.8, -13], plate: [0, -13.4], cup: [6.8, -13] } : { lantern: [-12.6, -6], plate: [-11.6, 4.6], cup: [12.4, 3.6] }, portrait ? 0.4 : -0.3);
    this.seat();
    const wide = this.count === 4 ? 10.2 : 8.9;
    const back = this.count === 2 ? -9.4 : this.count === 3 ? -8.4 : -10;
    this.stage.points = [[-wide, 2.4, back + 1.4], [wide, 2.4, back + 1.4], [-8.9, floor, 8.6], [Math.min(wide, 8.2), floor, 8.6]].map(([x, y, z]) => new Vector3(x, y, z));
  }

  private placeOf(seat: number) {
    const [x, z] = layoutOf[this.count][(seat - this.front + this.count) % this.count];
    return new Vector3(x, floor + 0.14, z);
  }

  private aside(seat: number) {
    const at = this.placeOf(seat);
    return seat === this.front ? at.add(new Vector3(-6.7, 0, -0.5)) : at.add(new Vector3(0, 0, -4.6)).setY(floor + 0.14);
  }

  private seat() {
    this.cups.forEach((cup, i) => {
      cup.group.visible = cup.mat.visible = i < this.count;
      if (i >= this.count) return;
      cup.home.copy(this.placeOf(i));
      cup.mat.position.copy(cup.home).setY(floor + 0.07);
      cup.group.position.copy(cup.open ? this.aside(i) : cup.home);
    });
    for (const [i, die] of this.dice.entries()) die.position.copy(this.spot(i));
    this.draw();
  }

  private spot(i: number) {
    const { seat } = this.dice[i];
    const mates = this.dice.flatMap((die, k) => (die.seat === seat ? [k] : []));
    const [x, z] = clusters[mates.length][mates.indexOf(i)];
    const wide = seat === this.front && this.cups[seat].open;
    const row = (mates.indexOf(i) - (mates.length - 1) / 2) * 1.62;
    return this.placeOf(seat).add(new Vector3(wide ? row : x, width / 2, wide ? 0 : z));
  }

  private face(value: number, i: number) {
    const heading = new Quaternion().setFromAxisAngle(axes[2], ((i * 2.399) % 1) * 0.9 - 0.45);
    return new Quaternion().setFromUnitVectors(axes[faces.indexOf((value || 1) as 1)], axes[2]).premultiply(heading);
  }

  dress(cloth: Cloth, finish: Finish) {
    Object.assign(this.leather, { roughness: 0.38 + finish.roughness * 0.5, metalness: finish.metalness * 0.6 });
    this.scenery.dress(cloth);
  }

  private draw() {
    const matrix = new Matrix4();
    this.dice.forEach(({ position, turn, scale }, i) => this.mesh.setMatrixAt(i, matrix.compose(position, turn, new Vector3(scale, scale, scale))));
    this.mesh.count = this.dice.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    let ring = 0;
    for (const i of this.lit) this.rings.setMatrixAt(ring++, matrix.compose(this.dice[i].position.clone().setY(floor + 0.17), new Quaternion(), new Vector3(1, 1, 1)));
    this.rings.count = ring;
    this.rings.instanceMatrix.needsUpdate = true;
    this.stage.redraw(true);
  }

  private hold(dice: number[][]) {
    this.lit.clear();
    this.dice.length = 0;
    dice.forEach((hand, seat) => hand.forEach(() => this.dice.push({ seat, position: new Vector3(), turn: new Quaternion(), scale: 1 })));
    dice.flat().forEach((value, i) => {
      this.dice[i].position.copy(this.spot(i));
      this.dice[i].turn = this.face(value, i);
      if (value === hidden) this.dice[i].scale = 0;
    });
  }

  show({ dice, players, bid }: State, front: number, open: number[]) {
    [this.count, this.front] = [players.length, front];
    this.cups.forEach((cup, i) => (cup.open = open.includes(i)));
    this.hold(dice);
    this.cups.forEach(({ group }) => (group.rotation.z = 0));
    this.write(bid);
    this.layout(this.portrait);
  }

  async lift(seat: number, open: boolean) {
    const cup = this.cups[seat];
    if (cup.open === open) return;
    cup.open = open;
    const [start, goal] = [cup.group.position.clone(), open ? this.aside(seat) : cup.home.clone()];
    const mine = this.dice.flatMap((die, i) => (die.seat === seat ? [{ die, from: die.position.clone(), to: this.spot(i) }] : []));
    await this.stage.animate(calm() ? 1 : 520, (t) => {
      cup.group.position.lerpVectors(start, goal, easeInOut(t));
      cup.group.position.y += Math.sin(t * Math.PI) * 4.2;
      cup.group.rotation.z = Math.sin(t * Math.PI) * 0.35 * (open ? 1 : -1);
      for (const { die, from, to } of mine) die.position.lerpVectors(from, to, easeOut(open ? t : Math.min(1, t * 2)));
      this.draw();
    });
  }

  async shake(state: State, front: number) {
    const showing = this.cups.flatMap(({ open }, i) => (open ? [i] : []));
    await Promise.all(showing.map((seat) => this.lift(seat, false)));
    const alive = state.dice.flatMap((hand, i) => (hand.length > 0 ? [i] : []));
    this.hold(state.dice);
    if (!calm()) {
      await this.stage.animate(620, (t) => {
        for (const seat of alive) {
          const { group, home } = this.cups[seat];
          const force = Math.sin(t * Math.PI);
          group.position.set(home.x + Math.sin(t * 40 + seat) * 0.4 * force, home.y + Math.abs(Math.sin(t * 24 + seat)) * 0.35 * force, home.z + Math.cos(t * 33 + seat) * 0.3 * force);
        }
      });
    }
    if (front !== this.front) {
      this.front = front;
      this.layout(this.portrait);
      this.stage.frame();
    }
    this.seat();
  }

  async reveal({ dice, bid }: Called, wild: boolean, heard: (count: number) => void, live: () => boolean) {
    this.hold(dice);
    this.draw();
    await Promise.all(dice.map((hand, seat) => (hand.length > 0 ? this.lift(seat, true) : undefined)));
    const flat = dice.flat();
    let found = 0;
    for (const [i, value] of flat.entries()) {
      if (!live()) return;
      if (matches([value], bid.face, wild) === 0) continue;
      found += 1;
      this.lit.add(i);
      heard(found);
      const base = this.dice[i].position.y;
      await this.stage.animate(190, (t) => {
        this.dice[i].position.y = base + Math.sin(t * Math.PI) * 0.8;
        this.dice[i].scale = 1 + Math.sin(t * Math.PI) * 0.14;
        this.draw();
      });
    }
  }

  async lose(seat: number) {
    const last = this.dice.findLastIndex((die) => die.seat === seat);
    if (last === -1) return;
    const die = this.dice[last];
    const start = die.position.clone();
    this.lit.delete(last);
    await this.stage.animate(520, (t) => {
      die.position.y = start.y + t * 4;
      die.scale = 1 - easeInOut(t);
      this.draw();
    });
  }

  write(bid?: Bid, found?: number) {
    const context = this.board.getContext("2d")!;
    const n = 768;
    context.fillStyle = "#16362f";
    context.fillRect(0, 0, n, n);
    context.save();
    context.translate(n / 2, n / 2);
    context.scale(1, 6 / 2.9);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#f3efe2";
    if (!bid) {
      context.font = `600 74px ${font}`;
      context.fillText("No bid yet", 0, 5);
    } else {
      context.font = `800 210px ${font}`;
      context.fillText(String(bid.count), -190, 14);
      context.font = `600 100px ${font}`;
      context.fillStyle = "#a9b8b0";
      context.fillText("×", -30, 10);
      context.fillStyle = "#fbf3e2";
      context.beginPath();
      context.roundRect(70, -88, 176, 176, 34);
      context.fill();
      context.fillStyle = bid.face === 1 ? colours[0].hex : "#17255a";
      for (const [x, y] of pipsOf[bid.face]) {
        context.beginPath();
        context.arc(158 + x * 47, y * 47, 17, 0, 7);
        context.fill();
      }
      if (found !== undefined) {
        context.font = `700 76px ${font}`;
        context.fillStyle = found >= bid.count ? "#7fd6a4" : "#ff8a75";
        context.fillText(`${found} found`, 0, 158);
      }
    }
    context.restore();
    this.boardMap.needsUpdate = true;
    this.stage.redraw();
  }

  celebrate() {
    void this.scenery.celebrate({ at: new Vector3(0, 2, 0), spin: false });
  }
}
