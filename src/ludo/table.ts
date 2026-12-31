import {
  CircleGeometry,
  Color,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  type Raycaster,
  RingGeometry,
  Vector2,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { colours } from "../palette.ts";
import type { cloths, finishes } from "../profile.ts";
import { Confetti } from "../stage/confetti.ts";
import { Dice, trayRadius } from "../stage/dice.ts";
import { easeInOut, easeOut, type Stage, calm } from "../stage/stage.ts";
import { cup, lantern, plate } from "../stage/props.ts";
import { boardTextures, clothTexture, clothWeave, duskTexture, shadowTexture, woodTexture } from "../stage/textures.ts";
import { cellOf, home, yard } from "./layout.ts";
import type { Move, State } from "./rules.ts";

const floor = -0.8;
const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const upright = new Quaternion();
const one = new Vector3(1, 1, 1);
type Seed = { colour: number; seed: number; position: Vector3; scale: number };

function seedGeometry() {
  const outline = [[0, 0], [0.36, 0], [0.4, 0.05], [0.4, 0.12], [0.34, 0.18], [0.25, 0.27], [0.18, 0.42], [0.145, 0.58], [0.16, 0.63], [0.21, 0.66], [0.21, 0.7], [0.15, 0.74]];
  const points = outline.map(([x, y]) => new Vector2(x, y));
  for (let i = 0; i <= 9; i++) {
    const angle = -0.95 + (i / 9) * (Math.PI / 2 + 0.95);
    points.push(new Vector2(Math.max(0, Math.cos(angle) * 0.235), 0.93 + Math.sin(angle) * 0.235));
  }
  return new LatheGeometry(points, 28);
}

export class Table {
  readonly dice: Dice;
  private readonly stage: Stage;
  private readonly seeds: Seed[] = [];
  private readonly mesh: InstancedMesh;
  private readonly rings: InstancedMesh;
  private readonly marks: InstancedMesh;
  private readonly ghosts: InstancedMesh;
  private moves: Move[] = [];
  private focused?: Move;
  private readonly tray: Mesh[] = [];
  private readonly cloth = new MeshStandardMaterial({ normalMap: clothWeave(), roughness: 0.95 });
  private readonly dusk = new MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false });
  private readonly glaze = new MeshStandardMaterial({ roughness: 0.2, envMapIntensity: 1.25 });
  private readonly props = { lantern: lantern(), cup: cup(), plate: plate() };
  private readonly confetti: Confetti;
  private movable: Seed[] = [];
  private party?: ReturnType<typeof setInterval>;
  private nudge?: ReturnType<typeof setInterval>;
  private portrait = false;
  private closeUp = false;

  constructor(stage: Stage) {
    this.stage = stage;
    const add = (mesh: Mesh, [x, y, z]: number[], { casts = false, lie = false } = {}) => {
      mesh.position.set(x, y, z);
      if (lie) mesh.quaternion.copy(flat);
      mesh.castShadow = casts;
      mesh.receiveShadow = true;
      stage.scene.add(mesh);
      return mesh;
    };
    const grain = woodTexture();
    const wood = new MeshStandardMaterial({ map: grain, roughness: 0.42 });
    add(new Mesh(new PlaneGeometry(90, 90), this.cloth), [0, floor, 0], { lie: true });
    const shade = new Mesh(new PlaneGeometry(20.5, 20.5), new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.85 }));
    add(shade, [0.3, floor + 0.01, 0.4], { lie: true }).receiveShadow = false;
    const dusk = new Mesh(new PlaneGeometry(90, 90), this.dusk);
    add(dusk, [2, floor + 0.02, 2], { lie: true }).receiveShadow = false;
    add(new Mesh(new RoundedBoxGeometry(16.1, 0.76, 16.1, 3, 0.16), wood), [0, floor + 0.36, 0], { casts: true });
    const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
    const detail = memory <= 3 ? 2048 : 3072;
    add(new Mesh(new PlaneGeometry(15, 15), new MeshStandardMaterial({ ...boardTextures(detail), roughness: 0.76, envMapIntensity: 0.4 })), [0, 0, 0], { lie: true });
    for (const [x, z, width, depth] of [[0, -7.86, 16.3, 0.66], [0, 7.86, 16.3, 0.66], [-7.86, 0, 0.66, 15.2], [7.86, 0, 0.66, 15.2]]) {
      add(new Mesh(new RoundedBoxGeometry(width, 0.72, depth, 3, 0.14), wood), [x, -0.1, z], { casts: true });
    }

    const rim = [[trayRadius + 0.36, 0], [trayRadius + 0.42, 0.42], [trayRadius + 0.3, 0.55], [trayRadius + 0.1, 0.55], [trayRadius, 0.42], [trayRadius, 0.1]];
    this.tray.push(
      add(new Mesh(new LatheGeometry(rim.map(([x, y]) => new Vector2(x, y)), 64), wood), [0, floor, 0], { casts: true }),
      add(new Mesh(new CircleGeometry(trayRadius + 0.05, 48), new MeshStandardMaterial({ color: "#5f2417", roughness: 0.98 })), [0, floor + 0.1, 0], { lie: true }),
    );
    this.dice = new Dice(stage);

    this.mesh = new InstancedMesh(seedGeometry(), this.glaze, 16);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    const glow = new MeshBasicMaterial({ color: "#fff3d6", transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false });
    this.rings = new InstancedMesh(new RingGeometry(0.44, 0.53, 40), glow, 16);
    this.marks = new InstancedMesh(new CircleGeometry(1, 28), new MeshBasicMaterial({ toneMapped: false }), 128);
    this.ghosts = new InstancedMesh(this.mesh.geometry, new MeshStandardMaterial({ transparent: true, opacity: 0.6, roughness: 0.35, depthWrite: false }), 8);
    for (const mesh of [this.marks, this.ghosts]) mesh.setColorAt(0, new Color());
    for (const mesh of [this.mesh, this.rings, this.marks, this.ghosts]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      stage.scene.add(mesh);
    }
    this.confetti = new Confetti(stage);
    for (const prop of Object.values(this.props)) prop.position.y = floor;
    stage.scene.add(...Object.values(this.props));
    stage.onLayout = (portrait) => this.layout(portrait);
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
    const spots = portrait ? { lantern: [-5.6, -11.6], plate: [0.2, -11.4], cup: [5.4, -11.5] } : { lantern: [-11.6, -5.5], plate: [-11.4, 0.6], cup: [12.4, -7.2] };
    for (const [name, [px, pz]] of Object.entries(spots)) {
      const prop = this.props[name as keyof typeof this.props];
      prop.position.set(px, floor, pz);
      prop.rotation.y = portrait ? 0.5 : -0.4;
    }
    const reach = trayRadius + 0.5;
    this.stage.points = [
      [-8.2, 0, -8.2], [8.2, 0, -8.2], [-8.2, 0, 8.2], [8.2, 0, 8.2], [-6, 1.3, -6.5], [6, 1.3, -6.5],
      ...(portrait && this.closeUp ? [] : portrait ? [[-reach, floor, z + reach], [reach, floor, z + reach]] : [[x + reach, floor, -reach], [x + reach, floor, reach]]),
    ].map(([px, py, pz]) => new Vector3(px, py, pz));
  }

  dress(cloth: (typeof cloths)[number], finish: (typeof finishes)[number]) {
    this.cloth.map?.dispose();
    this.dusk.map?.dispose();
    this.cloth.map = clothTexture(cloth.ground, cloth.line);
    this.dusk.map = duskTexture(cloth.night);
    this.cloth.needsUpdate = this.dusk.needsUpdate = true;
    Object.assign(this.glaze, { roughness: finish.roughness, metalness: finish.metalness });
    this.stage.mood(cloth.night);
    this.stage.redraw(true);
  }

  cheer(colour: number, power: number) {
    if (calm()) return;
    const [x, y] = power > 1 ? [7, 7] : cellOf(colour, 1, home);
    this.confetti.burst(new Vector3(x - 7, 0.5, y - 7), power > 1 ? [...colours.map(({ hex }) => hex), "#fff3d6"] : [colours[colour].hex, "#fff3d6", "#f2b233"], power > 1 ? 130 : 34, power);
  }

  async celebrate(colour: number) {
    if (calm()) return;
    this.cheer(colour, 2.4);
    clearInterval(this.party);
    const party = (this.party = setInterval(() => this.cheer(colour, 2.1), 900));
    let turned = 0;
    await this.stage.animate(5200, (t) => {
      if (this.party !== party) return;
      const turn = easeInOut(t) * Math.PI * 2;
      this.stage.yaw += turn - turned;
      turned = turn;
      this.stage.frame();
    });
    clearInterval(party);
  }

  calmDown() {
    clearInterval(this.party);
    this.party = undefined;
  }

  show(state: State) {
    this.seeds.length = 0;
    state.seeds.forEach((positions, colour) => positions.forEach((_, seed) => this.seeds.push({ colour, seed, position: new Vector3(), scale: 1 })));
    this.seeds.forEach(({ colour }, i) => this.mesh.setColorAt(i, new Color(colours[colour].hex)));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.count = this.seeds.length;
    this.dice.setCount(state.rules.dice);
    if (state.dice.length > 0) this.dice.show(state.dice);
    this.settle(state);
    this.highlight([]);
  }

  private resting(state: State, { colour, seed }: { colour: number; seed: number }): { spot: Vector3; scale: number } {
    const position = state.seeds[colour][seed];
    const [x, y] = cellOf(colour, seed, position);
    const spot = new Vector3(x - 7, 0, y - 7);
    if (position === yard) return { spot, scale: 1.08 };
    if (position === home) return { spot, scale: 0.62 };
    const sharing = this.seeds.filter((other) => {
      const [ox, oy] = cellOf(other.colour, other.seed, state.seeds[other.colour][other.seed]);
      return state.seeds[other.colour][other.seed] !== yard && ox === x && oy === y;
    });
    if (sharing.length < 2) return { spot, scale: 1 };
    const place = sharing.findIndex((other) => other.colour === colour && other.seed === seed);
    const angle = (place / sharing.length) * Math.PI * 2 + 0.6;
    spot.x += Math.cos(angle) * 0.24;
    spot.z += Math.sin(angle) * 0.24;
    return { spot, scale: 0.72 };
  }

  private settle(state: State) {
    for (const seed of this.seeds) {
      const { spot, scale } = this.resting(state, seed);
      seed.position.copy(spot);
      seed.scale = scale;
    }
    this.draw();
  }

  private draw() {
    const matrix = new Matrix4();
    this.seeds.forEach(({ position, scale }, i) => this.mesh.setMatrixAt(i, matrix.compose(position, upright, new Vector3(scale, scale, scale))));
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.boundingSphere = null;
    this.stage.redraw(true);
  }

  highlight(moves: Move[]) {
    clearInterval(this.nudge);
    const matrix = new Matrix4();
    const chosen = this.seeds.filter(({ colour, seed }) => moves.some((move) => move.colour === colour && move.seed === seed));
    chosen.forEach(({ position, scale }, i) => this.rings.setMatrixAt(i, matrix.compose(new Vector3(position.x, 0.03, position.z), flat, one.clone().multiplyScalar(scale))));
    this.moves = moves;
    this.focused = undefined;
    this.preview(moves);
    this.movable = chosen;
    if (chosen.length > 0 && !calm()) this.nudge = setInterval(() => void this.bounce(), 1500);
    this.rings.count = chosen.length;
    this.rings.instanceMatrix.needsUpdate = true;
    this.stage.redraw();
  }

  focus(move?: Move) {
    if (move?.colour === this.focused?.colour && move?.seed === this.focused?.seed) return;
    this.focused = move;
    this.preview(move ? [move] : this.moves);
  }

  private preview(moves: Move[]) {
    const matrix = new Matrix4();
    const ends = moves.filter((move, i) => moves.findIndex((other) => other.colour === move.colour && other.land === move.land) === i);
    let marks = 0;
    const mark = (place: Vector3, height: number, radius: number, colour: string) => {
      this.marks.setMatrixAt(marks, matrix.compose(place.clone().setY(height), flat, one.clone().multiplyScalar(radius)));
      this.marks.setColorAt(marks++, new Color(colour));
    };
    ends.forEach(({ colour, seed, from, land, captures }, i) => {
      const at = (position: number) => {
        const [x, y] = cellOf(colour, seed, position);
        return new Vector3(x - 7, 0, y - 7);
      };
      const { hex } = colours[colour];
      for (let position = Math.max(from + 1, 0); position < land; position++) {
        mark(at(position), 0.03, 0.17, "#fff8e8");
        mark(at(position), 0.035, 0.12, hex);
      }
      const end = at(land);
      mark(end, 0.04, 0.47, captures.length > 0 ? "#e0261a" : "#fff8e8");
      mark(end, 0.045, 0.39, captures.length > 0 ? "#fff8e8" : hex);
      const taken = this.seeds.some(({ position }) => Math.hypot(position.x - end.x, position.z - end.z) < 0.4);
      const size = land === home ? 0.62 : 0.9;
      this.ghosts.setMatrixAt(i, matrix.compose(end.setY(taken ? 1.25 : 0.06), upright, new Vector3(size, size, size)));
      this.ghosts.setColorAt(i, new Color(hex));
    });
    this.marks.count = marks;
    this.ghosts.count = ends.length;
    for (const mesh of [this.marks, this.ghosts]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.stage.redraw();
  }

  private bounce() {
    if (this.stage.struggling) return;
    const waiting = this.movable;
    return this.stage.animate(460, (t) => {
      if (waiting !== this.movable) return;
      for (const seed of waiting) seed.position.y = Math.sin(t * Math.PI) * 0.34;
      this.draw();
    }, true, true);
  }

  pick(ray: Raycaster, moves: Move[]): Move | undefined {
    const near = (point: Vector3) => {
      const gap = new Vector3();
      ray.ray.closestPointToPoint(point, gap);
      return gap.distanceTo(point);
    };
    const options = moves.flatMap((move) => {
      const seed = this.seeds.find(({ colour, seed: index }) => colour === move.colour && index === move.seed)!;
      const [x, y] = cellOf(move.colour, move.seed, move.land);
      return [
        { move, gap: near(seed.position.clone().setY(0.5)) },
        { move, gap: near(new Vector3(x - 7, 0, y - 7)) + 0.12 },
      ];
    });
    const best = options.sort((a, b) => a.gap - b.gap)[0];
    return best && best.gap < 0.95 ? best.move : undefined;
  }

  async move(move: Move, after: State, onStep: (kind: "hop" | "enter" | "knockOut", step: number) => void) {
    this.movable = [];
    const { colour, seed, from, land, captures } = move;
    const piece = this.seeds.find((other) => other.colour === colour && other.seed === seed)!;
    const spots = from === yard ? [0] : Array.from({ length: land - from }, (_, i) => from + i + 1);
    const hop = async (target: Vector3, height: number, duration: number, scale = 1) => {
      const [start, size] = [piece.position.clone(), piece.scale];
      await this.stage.animate(duration, (t) => {
        piece.position.lerpVectors(start, target, easeInOut(t));
        piece.position.y = Math.sin(t * Math.PI) * height;
        piece.scale = size + (scale - size) * t;
        this.draw();
      });
    };
    for (const [i, position] of spots.entries()) {
      const [x, y] = cellOf(colour, seed, position);
      await hop(new Vector3(x - 7, 0, y - 7), from === yard ? 1.5 : 0.55, from === yard ? 380 : 135);
      onStep(from === yard ? "enter" : "hop", i);
    }
    if (captures.length > 0) {
      onStep("knockOut", 0);
      this.stage.shake(0.3);
      const [x, y] = cellOf(colour, seed, land);
      this.confetti.burst(new Vector3(x - 7, 0.4, y - 7), [...captures.map((one) => colours[one.colour].hex), "#fff3d6"], 40, 0.9);
    }
    const sent = captures.map((captured) => {
      const other = this.seeds.find((item) => item.colour === captured.colour && item.seed === captured.seed)!;
      const start = other.position.clone();
      const { spot, scale } = this.resting(after, captured);
      return this.stage.animate(620, (t) => {
        other.position.lerpVectors(start, spot, easeOut(t));
        other.position.y = Math.sin(t * Math.PI) * 4.6;
        other.scale = scale;
        this.draw();
      });
    });
    await Promise.all(sent);
    const goals = this.seeds.map((item) => this.resting(after, item));
    const starts = this.seeds.map(({ position, scale }) => ({ position: position.clone(), scale }));
    await this.stage.animate(120, (t) => {
      this.seeds.forEach((item, i) => {
        item.position.lerpVectors(starts[i].position, goals[i].spot, t);
        item.scale = starts[i].scale + (goals[i].scale - starts[i].scale) * t;
      });
      this.draw();
    });
  }

  tapsTray(ray: Raycaster): boolean {
    return ray.intersectObjects(this.tray).length > 0 || ray.intersectObject(this.dice.mesh).length > 0;
  }

}
