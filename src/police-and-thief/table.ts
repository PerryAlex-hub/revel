import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  type Raycaster,
  RingGeometry,
  Shape,
  SphereGeometry,
  SpotLight,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Cloth, Finish } from "../profile.ts";
import { pawnGeometry } from "../stage/pieces.ts";
import { random } from "../stage/random.ts";
import { floor, Scenery } from "../stage/scenery.ts";
import { calm, easeInOut, type Stage } from "../stage/stage.ts";
import { canvas, glowTexture, texture, woodTexture } from "../stage/textures.ts";
import { houses, type Search, side, type State } from "./rules.ts";

const pitch = 3.7;
const deep = 4.5;
const half = (side * pitch) / 2 + 0.35;
const long = (side * deep) / 2 + 0.2;
const top = floor + 0.62;
const walls = ["#d9774a", "#e8c07a", "#7fa7a0", "#c9d3c0", "#b8617a", "#e3dcc8", "#6f8fbf", "#d8a24a"];
const roofs = ["#7a2f1f", "#4a3b52", "#2f4a52", "#8a4a26"];
const font = '"Gabarito Variable", system-ui, sans-serif';
const [dark, warm] = [new Color("#1a1d33"), new Color("#ffc764")];

const lot = (house: number) => new Vector3(((house % side) - (side - 1) / 2) * pitch, top, (Math.floor(house / side) - (side - 1) / 2) * deep);
const door = (house: number) => lot(house).add(new Vector3(0.1, 0, 1.3));

function tint(geometry: BufferGeometry, hex: string) {
  const shade = new Color(hex);
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  plain.setAttribute("color", new Float32BufferAttribute(Array.from({ length: plain.attributes.position.count }, () => shade.toArray()).flat(), 3));
  plain.deleteAttribute("uv");
  return plain;
}

function town() {
  const next = random(12);
  const parts: BufferGeometry[] = [];
  const windows: Matrix4[] = [];
  for (let house = 0; house < houses; house++) {
    const { x, z } = lot(house);
    const [wide, thick, tall] = [2.05 + next() * 0.3, 1.5, 1.05 + next() * 0.25];
    const back = z - 0.85;
    const put = (geometry: BufferGeometry, hex: string, at: number[]) => parts.push(tint(geometry, hex).translate(x + at[0], top + at[1], back + at[2]));
    put(new BoxGeometry(wide, tall, thick), walls[(house * 5 + (house >> 2)) % walls.length], [0, tall / 2, 0]);
    const gable = new Shape();
    gable.moveTo(-wide / 2 - 0.16, 0).lineTo(wide / 2 + 0.16, 0).lineTo(0, 0.8).lineTo(-wide / 2 - 0.16, 0);
    put(new ExtrudeGeometry(gable, { depth: thick + 0.36, bevelEnabled: false }), roofs[(house * 3 + 1) % roofs.length], [0, tall, -thick / 2 - 0.18]);
    put(new BoxGeometry(0.26, 0.7, 0.26), "#6b5a50", [wide * 0.27, tall + 0.72, -0.3]);
    put(new BoxGeometry(0.46, 0.86, 0.08), "#3c1f14", [0.1, 0.43, thick / 2 + 0.02]);
    put(new BoxGeometry(0.7, 0.09, 0.34), "#b9b2a6", [0.1, 0.045, thick / 2 + 0.16]);
    for (const [wx, wy] of [[-0.62, 0.72], [0.72, 0.72]]) {
      put(new BoxGeometry(0.46, 0.5, 0.05), "#f2ead8", [wx, wy, thick / 2 + 0.01]);
      windows.push(new Matrix4().makeTranslation(x + wx, top + wy, back + thick / 2 + 0.045));
    }
    const bush = x + 1.42;
    put(new CylinderGeometry(0.07, 0.09, 0.4, 7), "#4b2d18", [bush - x, 0.2, 0.9]);
    put(new ConeGeometry(0.4, 0.95, 9), next() > 0.5 ? "#2d6b48" : "#3c7d4a", [bush - x, 0.8, 0.9]);
  }
  return { mesh: mergeGeometries(parts), windows };
}

const ground = () =>
  texture(canvas(1024, (context, n) => {
    const next = random(3);
    context.fillStyle = "#4c5160";
    context.fillRect(0, 0, n, n);
    for (let i = 0; i < 9000; i++) {
      context.fillStyle = next() > 0.5 ? "rgb(255 255 255 / 0.05)" : "rgb(0 0 0 / 0.08)";
      context.fillRect(next() * n, next() * n, 3, 3);
    }
    const unit = n / (half * 2);
    context.scale(1, half / long);
    for (let house = 0; house < houses; house++) {
      const { x, z } = lot(house);
      context.fillStyle = "#3f6b4c";
      context.beginPath();
      context.roundRect((x + half - 1.42) * unit, (z + long - 1.75) * unit, 3.08 * unit, 2.3 * unit, unit * 0.22);
      context.fill();
      context.fillStyle = "#c9b48e";
      context.fillRect((x + half - 0.12) * unit, (z + long + 0.05) * unit, 0.44 * unit, 0.62 * unit);
    }
    context.strokeStyle = "rgb(255 226 150 / 0.55)";
    context.lineWidth = unit * 0.06;
    context.setLineDash([unit * 0.4, unit * 0.34]);
    for (let i = 0; i < side; i++) {
      const z = ((i - (side - 1) / 2) * deep + 1.6 + long) * unit;
      context.beginPath();
      context.moveTo(0, z);
      context.lineTo(n, z);
      context.stroke();
    }
  }));

const prints = () =>
  texture(canvas(128, (context) => {
    context.fillStyle = "#ffe2a0";
    for (const [x, y] of [[44, 82], [84, 44]]) {
      context.beginPath();
      context.ellipse(x, y, 13, 21, 0, 0, 7);
      context.ellipse(x, y + 31, 10, 9, 0, 0, 7);
      context.fill();
    }
  }));

class Sign {
  readonly sprite = new Sprite(new SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false }));
  private readonly board = document.createElement("canvas");
  private readonly map = new CanvasTexture(this.board);

  constructor() {
    this.board.width = this.board.height = 160;
    this.map.colorSpace = SRGBColorSpace;
    this.sprite.material.map = this.map;
    this.sprite.renderOrder = 5;
    this.sprite.visible = false;
  }

  write(house: number, text: string, strong: boolean) {
    const context = this.board.getContext("2d")!;
    context.clearRect(0, 0, 160, 160);
    context.fillStyle = strong ? "#f2b233" : "#f7ecd8";
    context.beginPath();
    context.arc(80, 80, 72, 0, 7);
    context.fill();
    context.fillStyle = "#17255a";
    context.font = `900 98px ${font}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, 80, 86);
    this.map.needsUpdate = true;
    this.sprite.position.copy(lot(house)).add(new Vector3(0, 2.3, -0.85));
    this.sprite.scale.setScalar(strong ? 1.5 : 1);
    this.sprite.material.opacity = strong ? 1 : 0.62;
    this.sprite.visible = true;
  }
}

function figure(coat: string, build: (group: Group) => void) {
  const group = new Group();
  const pawn = new Mesh(pawnGeometry(), new MeshStandardMaterial({ color: coat, roughness: 0.4 }));
  group.add(pawn);
  build(group);
  group.traverse((part) => (part.castShadow = part.receiveShadow = true));
  group.scale.setScalar(1.35);
  return group;
}

const piece = (group: Group, geometry: BufferGeometry, hex: string, [x, y, z]: number[]) => {
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ color: hex, roughness: 0.45 }));
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
};

export class Table {
  readonly scenery: Scenery;
  private readonly stage: Stage;
  private readonly windows: InstancedMesh;
  private readonly rings: InstancedMesh;
  private readonly tracks: InstancedMesh;
  private readonly signs = [new Sign(), new Sign(), new Sign()];
  private readonly thief: Group;
  private readonly police: Group;
  private readonly torch = new SpotLight("#fff0c4", 0, 14, 0.42, 0.5, 1.2);
  private readonly hint: Mesh;
  private walk: number[] = [];

  constructor(stage: Stage) {
    this.stage = stage;
    stage.rests = [1.12, 1.02];
    this.scenery = new Scenery(stage);
    Object.assign(stage.lamp, { intensity: 2.5 });
    stage.lamp.color.set("#dcd8f2");
    const lie = (geometry: BufferGeometry) => geometry.rotateX(-Math.PI / 2);
    const add = (mesh: Mesh) => {
      mesh.castShadow = mesh.receiveShadow = true;
      stage.scene.add(mesh);
      return mesh;
    };
    add(new Mesh(new RoundedBoxGeometry(half * 2 + 0.9, 0.6, long * 2 + 0.9, 3, 0.16), new MeshStandardMaterial({ map: woodTexture(), roughness: 0.42 }))).position.y = floor + 0.3;
    add(new Mesh(lie(new PlaneGeometry(half * 2, long * 2)), new MeshStandardMaterial({ map: ground(), roughness: 0.95 }))).position.y = top - 0.005;
    const { mesh, windows } = town();
    add(new Mesh(mesh, new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })));
    this.windows = new InstancedMesh(new PlaneGeometry(0.36, 0.4), new MeshBasicMaterial({ toneMapped: false }), windows.length);
    windows.forEach((matrix, i) => this.windows.setMatrixAt(i, matrix));
    const flat = (geometry: BufferGeometry, material: MeshBasicMaterial) => {
      const made = new InstancedMesh(geometry, material, houses);
      made.count = 0;
      made.frustumCulled = false;
      return made;
    };
    this.rings = flat(lie(new RingGeometry(0.5, 0.64, 40)), new MeshBasicMaterial({ color: "#ffd36b", transparent: true, depthWrite: false, toneMapped: false }));
    this.tracks = flat(lie(new PlaneGeometry(0.95, 0.95)), new MeshBasicMaterial({ map: prints(), transparent: true, depthWrite: false, toneMapped: false }));
    this.hint = new Mesh(lie(new CircleGeometry(0.62, 40)), new MeshBasicMaterial({ color: "#ffd36b", transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
    this.hint.visible = false;
    for (const [i, sx] of [-1, 1].entries()) {
      for (const sz of [-1, 1]) {
        const post = add(new Mesh(new CylinderGeometry(0.05, 0.08, 1.9, 8), new MeshStandardMaterial({ color: "#222633", roughness: 0.4 })));
        post.position.set(sx * (half - 0.2), top + 0.95, sz * (long - 0.2));
        const glow = new Sprite(new SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, opacity: 0.9 }));
        glow.position.copy(post.position).setY(top + 1.95);
        glow.scale.setScalar(2.1 + i * 0.01);
        stage.scene.add(glow);
      }
    }
    this.thief = figure("#23222b", (group) => {
      piece(group, new TorusGeometry(0.2, 0.062, 8, 24).rotateX(Math.PI / 2), "#f1ead9", [0, 0.99, 0]);
      piece(group, new SphereGeometry(0.27, 18, 14).scale(1, 1.15, 0.9), "#b98a4e", [-0.34, 0.5, -0.12]);
      piece(group, new CylinderGeometry(0.045, 0.09, 0.14, 10), "#8f6636", [-0.34, 0.85, -0.12]);
      for (const x of [-0.08, 0.08]) piece(group, new SphereGeometry(0.035, 8, 8), "#1c1008", [x, 1, 0.245]);
    });
    this.police = figure("#1f4fa8", (group) => {
      piece(group, new CylinderGeometry(0.27, 0.225, 0.14, 24), "#12265c", [0, 1.16, 0]);
      piece(group, new CylinderGeometry(0.23, 0.23, 0.035, 24, 1, false, -1.1, 2.2), "#0b1230", [0, 1.09, 0.12]);
      piece(group, new SphereGeometry(0.05, 10, 8), "#f2b233", [0, 1.17, 0.25]);
      piece(group, new CylinderGeometry(0.05, 0.08, 0.32, 12).rotateX(Math.PI / 2), "#f2b233", [0.3, 0.55, 0.2]);
    });
    this.torch.target = new Group();
    stage.scene.add(this.windows, this.rings, this.tracks, this.hint, this.thief, this.police, this.torch, this.torch.target, ...this.signs.map(({ sprite }) => sprite));
    this.light();
    void document.fonts.load(`900 100px ${font}`, "0").catch(() => {});
    stage.onLayout = (portrait) => {
      this.scenery.place(portrait ? { lantern: [-5.4, -12.2], plate: [0, -12.6], cup: [5.4, -12.2] } : { lantern: [-12.4, -5], plate: [-12.4, 4.8], cup: [12, 4.4] }, portrait ? 0.4 : -0.3);
      const [edge, far] = [half + 0.45, long + 0.45];
      stage.points = [[-edge, 2, -far], [edge, 2, -far], [-edge, floor, far], [edge, floor, far]].map(([x, y, z]) => new Vector3(x, y, z));
    };
  }

  dress(cloth: Cloth, finish: Finish) {
    for (const group of [this.thief, this.police]) Object.assign((group.children[0] as Mesh).material, { roughness: finish.roughness + 0.1, metalness: finish.metalness });
    this.scenery.dress(cloth);
  }

  private light(house?: number) {
    for (let i = 0; i < this.windows.count; i++) this.windows.setColorAt(i, Math.floor(i / 2) === house ? warm : i % 5 === 3 ? new Color("#7a5a3a") : dark);
    this.windows.instanceColor!.needsUpdate = true;
    this.stage.redraw();
  }

  private mark(mesh: InstancedMesh, spots: number[], height: number) {
    const matrix = new Matrix4();
    spots.forEach((house, i) => mesh.setMatrixAt(i, matrix.compose(door(house).add(new Vector3(0, height, mesh === this.tracks ? 0.5 : 0)), new Quaternion(), new Vector3(1, 1, 1))));
    mesh.count = spots.length;
    mesh.instanceMatrix.needsUpdate = true;
    this.stage.redraw();
  }

  allow(spots: number[]) {
    this.mark(this.rings, spots, 0.03);
    if (spots.length === 0) this.hint.visible = false;
  }

  aim(house?: number) {
    this.hint.visible = house !== undefined;
    if (house !== undefined) this.hint.position.copy(door(house)).setY(top + 0.025);
    this.stage.redraw();
  }

  clues(searches: Search[]) {
    const last = searches.slice(-3).reverse();
    this.signs.forEach((sign, i) => {
      sign.sprite.visible = false;
      if (last[i] && !last.slice(0, i).some(({ house }) => house === last[i].house)) sign.write(last[i].house, String(last[i].far), i === 0);
    });
    this.stage.redraw();
  }

  show({ path, searches }: State, open: boolean) {
    this.walk = open ? path : [];
    this.clues(searches);
    this.light(searches.at(-1)?.house);
    this.allow([]);
    this.reveal(open);
    this.police.position.copy(searches.length > 0 ? door(searches.at(-1)!.house) : new Vector3(half - 0.5, top, long - 0.6));
    this.police.rotation.y = 0;
    this.torch.intensity = 0;
    this.stage.redraw(true);
  }

  reveal(open: boolean, path = this.walk) {
    this.walk = open ? path : [];
    const known = this.walk.length > 0 && !this.walk.includes(-1);
    this.thief.visible = known;
    if (known) this.thief.position.copy(door(this.walk.at(-1)!)).add(new Vector3(-0.42, 0, 0));
    this.mark(this.tracks, known ? [...new Set(this.walk)] : [], 0.02);
    this.stage.redraw(true);
  }

  private async step(who: Group, to: Vector3, time: number) {
    const from = who.position.clone();
    const way = to.clone().sub(from);
    if (way.length() > 0.05) who.rotation.y = Math.atan2(way.x, way.z);
    const hops = Math.max(2, Math.round(way.length() / 1.2));
    await this.stage.animate(calm() ? 1 : time, (t) => {
      who.position.lerpVectors(from, to, easeInOut(t));
      who.position.y = top + Math.abs(Math.sin(t * Math.PI * hops)) * 0.32;
    });
    who.rotation.y = 0;
  }

  async sneak(path: number[]) {
    this.allow([]);
    if (path.length > 1) {
      this.thief.visible = true;
      await this.step(this.thief, door(path.at(-1)!).add(new Vector3(-0.42, 0, 0)), 620);
    }
    this.reveal(true, path);
  }

  async patrol(house: number) {
    this.allow([]);
    await this.step(this.police, door(house).add(new Vector3(0.42, 0, 0)), 760);
    this.torch.position.copy(door(house)).add(new Vector3(0.5, 2.6, 2.6));
    this.torch.target.position.copy(lot(house)).add(new Vector3(0, 0.6, 0));
    this.torch.target.updateMatrixWorld();
    await this.stage.animate(260, (t) => (this.torch.intensity = t * 95));
    this.light(house);
  }

  async replay(path: number[], heard: () => void, live: () => boolean) {
    this.clues([]);
    this.reveal(true, path.slice(0, 1));
    for (let i = 1; i < path.length && live(); i++) {
      heard();
      await this.sneak(path.slice(0, i + 1));
    }
  }

  async caught() {
    await this.stage.animate(calm() ? 1 : 700, (t) => {
      this.thief.position.y = top + Math.abs(Math.sin(t * Math.PI * 2)) * 0.8 * (1 - t);
      this.thief.rotation.y = t * Math.PI * 4;
    });
    this.thief.rotation.y = 0;
  }

  pick(ray: Raycaster): number | undefined {
    const { origin, direction } = ray.ray;
    const reach = (top + 0.7 - origin.y) / direction.y;
    const [x, z] = [origin.x + direction.x * reach, origin.z + direction.z * reach];
    const [column, row] = [Math.round(x / pitch + (side - 1) / 2), Math.round((z + 0.1) / deep + (side - 1) / 2)];
    return column >= 0 && column < side && row >= 0 && row < side ? row * side + column : undefined;
  }

  celebrate() {
    void this.scenery.celebrate({ at: new Vector3(0, 2, 0), spin: false });
  }
}
