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
import { Dice, trayRadius } from "../stage/dice.ts";
import { easeInOut, easeOut, type Stage } from "../stage/stage.ts";
import { boardTextures, clothTextures, duskTexture, shadowTexture, woodTexture } from "../stage/textures.ts";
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
  private readonly targets: InstancedMesh;
  private readonly tray: Mesh[] = [];
  private state?: State;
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
    add(new Mesh(new PlaneGeometry(90, 90), new MeshStandardMaterial({ ...clothTextures(), roughness: 0.95 })), [0, floor, 0], { lie: true });
    const shade = new Mesh(new PlaneGeometry(20.5, 20.5), new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.85 }));
    add(shade, [0.3, floor + 0.01, 0.4], { lie: true }).receiveShadow = false;
    const dusk = new Mesh(new PlaneGeometry(90, 90), new MeshBasicMaterial({ map: duskTexture(), transparent: true, depthWrite: false, fog: false }));
    add(dusk, [2, floor + 0.02, 2], { lie: true }).receiveShadow = false;
    add(new Mesh(new RoundedBoxGeometry(16.1, 0.76, 16.1, 3, 0.16), wood), [0, floor + 0.36, 0], { casts: true });
    const detail = Math.min(window.innerWidth, window.innerHeight) * window.devicePixelRatio > 620 ? 2048 : 1024;
    add(new Mesh(new PlaneGeometry(15, 15), new MeshStandardMaterial({ ...boardTextures(detail), roughness: 1, envMapIntensity: 0.4 })), [0, 0, 0], { lie: true });
    for (const [x, z, width, depth] of [[0, -7.86, 16.3, 0.66], [0, 7.86, 16.3, 0.66], [-7.86, 0, 0.66, 15.2], [7.86, 0, 0.66, 15.2]]) {
      add(new Mesh(new RoundedBoxGeometry(width, 0.72, depth, 3, 0.14), wood), [x, -0.1, z], { casts: true });
    }

    const rim = [[trayRadius + 0.36, 0], [trayRadius + 0.42, 0.42], [trayRadius + 0.3, 0.55], [trayRadius + 0.1, 0.55], [trayRadius, 0.42], [trayRadius, 0.1]];
    this.tray.push(
      add(new Mesh(new LatheGeometry(rim.map(([x, y]) => new Vector2(x, y)), 64), wood), [0, floor, 0], { casts: true }),
      add(new Mesh(new CircleGeometry(trayRadius + 0.05, 48), new MeshStandardMaterial({ color: "#5f2417", roughness: 0.98 })), [0, floor + 0.1, 0], { lie: true }),
    );
    this.dice = new Dice(stage);

    this.mesh = new InstancedMesh(seedGeometry(), new MeshStandardMaterial({ roughness: 0.2, envMapIntensity: 1.25 }), 16);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    const glow = new MeshBasicMaterial({ color: "#fff3d6", transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false });
    this.rings = new InstancedMesh(new RingGeometry(0.44, 0.53, 40), glow, 16);
    this.targets = new InstancedMesh(new CircleGeometry(0.15, 24), glow, 16);
    for (const mesh of [this.mesh, this.rings, this.targets]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      stage.scene.add(mesh);
    }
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
    const reach = trayRadius + 0.5;
    this.stage.points = [
      [-8.2, 0, -8.2], [8.2, 0, -8.2], [-8.2, 0, 8.2], [8.2, 0, 8.2], [-6, 1.3, -6.5], [6, 1.3, -6.5],
      ...(portrait && this.closeUp ? [] : portrait ? [[-reach, floor, z + reach], [reach, floor, z + reach]] : [[x + reach, floor, -reach], [x + reach, floor, reach]]),
    ].map(([px, py, pz]) => new Vector3(px, py, pz));
  }

  show(state: State) {
    this.state = state;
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
    const matrix = new Matrix4();
    const chosen = this.seeds.filter(({ colour, seed }) => moves.some((move) => move.colour === colour && move.seed === seed));
    chosen.forEach(({ position, scale }, i) => this.rings.setMatrixAt(i, matrix.compose(new Vector3(position.x, 0.03, position.z), flat, one.clone().multiplyScalar(scale))));
    moves.slice(0, 16).forEach(({ colour, seed, land }, i) => {
      const [x, y] = cellOf(colour, seed, land);
      this.targets.setMatrixAt(i, matrix.compose(new Vector3(x - 7, 0.035, y - 7), flat, one));
    });
    this.rings.count = chosen.length;
    this.targets.count = Math.min(16, moves.length);
    this.rings.instanceMatrix.needsUpdate = this.targets.instanceMatrix.needsUpdate = true;
    this.stage.redraw();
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

  async move(move: Move, after: State, onStep: (strength: number) => void) {
    const { colour, seed, from, land, to, captures } = move;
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
      onStep(height > 1 ? 0.8 : 0.35);
    };
    for (const position of spots) {
      const [x, y] = cellOf(colour, seed, position);
      await hop(new Vector3(x - 7, 0, y - 7), from === yard ? 1.5 : 0.55, from === yard ? 380 : 135);
    }
    const sent = captures.map((captured) => {
      const other = this.seeds.find((item) => item.colour === captured.colour && item.seed === captured.seed)!;
      const start = other.position.clone();
      const { spot, scale } = this.resting(after, captured);
      return this.stage.animate(620, (t) => {
        other.position.lerpVectors(start, spot, easeOut(t));
        other.position.y = Math.sin(t * Math.PI) * 3.4;
        other.scale = scale;
        this.draw();
      });
    });
    await Promise.all(sent);
    if (sent.length > 0) onStep(1);
    if (to !== land) await hop(this.resting(after, move).spot, 3, 620, 0.62);
    this.state = after;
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

  get current() {
    return this.state;
  }
}
