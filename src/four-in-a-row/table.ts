import {
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  Plane,
  PlaneGeometry,
  type Raycaster,
  Shape,
  Vector2,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { colours } from "../palette.ts";
import type { Cloth, Finish } from "../profile.ts";
import { floor, Scenery } from "../stage/scenery.ts";
import { calm, type Stage } from "../stage/stage.ts";
import { shadowTexture, woodTexture } from "../stage/textures.ts";
import { columns, empty, rows } from "./rules.ts";

export const shades = [colours[0], colours[2]];
const cell = 2;
const [halfWidth, height] = [(columns * cell) / 2 + 0.35, rows * cell + 0.5];
const foot = floor + 0.9;
const [radius, hole, gap] = [0.91, 0.79, 0.34];

function plate() {
  const shape = new Shape();
  const corner = 0.5;
  shape.moveTo(-halfWidth + corner, 0);
  shape.lineTo(halfWidth - corner, 0).quadraticCurveTo(halfWidth, 0, halfWidth, corner);
  shape.lineTo(halfWidth, height - corner).quadraticCurveTo(halfWidth, height, halfWidth - corner, height);
  shape.lineTo(-halfWidth + corner, height).quadraticCurveTo(-halfWidth, height, -halfWidth, height - corner);
  shape.lineTo(-halfWidth, corner).quadraticCurveTo(-halfWidth, 0, -halfWidth + corner, 0);
  for (let i = 0; i < rows * columns; i++) {
    const path = new Path();
    path.absarc(((i % columns) - (columns - 1) / 2) * cell, (Math.floor(i / columns) + 0.5) * cell + 0.25, hole, 0, Math.PI * 2, true);
    shape.holes.push(path);
  }
  const geometry = new ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 28 });
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 14, uv.getY(i) / 14);
  return geometry;
}

function discGeometry() {
  const outline = [[0, 0.13], [0.42, 0.13], [0.46, 0.2], [0.55, 0.2], [0.6, 0.13], [0.74, 0.15], [0.86, 0.17], [radius, 0.1], [radius, -0.1], [0.86, -0.17], [0.74, -0.15], [0.6, -0.13], [0.55, -0.2], [0.46, -0.2], [0.42, -0.13], [0, -0.13]];
  return new LatheGeometry(outline.reverse().map(([x, y]) => new Vector2(x, y)), 48).rotateX(Math.PI / 2);
}

export class Table {
  readonly scenery: Scenery;
  private readonly stage: Stage;
  private readonly board = new Group();
  private readonly geometry = discGeometry();
  private readonly paints = shades.map(({ hex }) => new MeshStandardMaterial({ color: hex }));
  private readonly discs = new Map<number, Mesh>();
  private readonly ghost: Mesh;
  private readonly shades: Mesh[] = [];
  private portrait = false;

  constructor(stage: Stage) {
    this.stage = stage;
    stage.rests = [0.68, 0.5];
    stage.lamp.position.set(-13, 20, 15);
    this.scenery = new Scenery(stage);
    const wood = new MeshStandardMaterial({ map: woodTexture(), roughness: 0.42 });
    const teak = new MeshStandardMaterial({ map: woodTexture("#a3683a", "#5a2f14", "#dba468"), roughness: 0.46 });
    const brass = new MeshStandardMaterial({ color: "#c08a35", roughness: 0.28, metalness: 0.9, envMapIntensity: 1.7 });
    const add = (mesh: Mesh, [x, y, z]: number[]) => {
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      this.board.add(mesh);
      return mesh;
    };
    const face = plate();
    add(new Mesh(face, teak), [0, foot, gap]);
    add(new Mesh(face, teak), [0, foot, -gap - 0.16]);
    for (const side of [-1, 1]) {
      add(new Mesh(new RoundedBoxGeometry(0.5, height + 0.9, 1.3, 3, 0.16), wood), [side * (halfWidth + 0.12), foot + height / 2 - 0.2, 0]);
      add(new Mesh(new RoundedBoxGeometry(0.9, 0.7, 6.4, 3, 0.24), wood), [side * (halfWidth + 0.12), floor + 0.35, 0]);
      add(new Mesh(new CylinderGeometry(0.17, 0.17, 0.2, 24).rotateX(Math.PI / 2), brass), [side * (halfWidth + 0.12), foot + height - 0.4, 0.64]);
      add(new Mesh(new CylinderGeometry(0.17, 0.17, 0.2, 24).rotateX(Math.PI / 2), brass), [side * (halfWidth + 0.12), foot + 0.4, 0.64]);
    }
    add(new Mesh(new RoundedBoxGeometry(halfWidth * 2, 0.34, 0.9, 3, 0.12), wood), [0, foot - 0.02, 0]);
    const shade = new Mesh(new PlaneGeometry(20, 9), new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.7 }));
    shade.rotation.x = -Math.PI / 2;
    shade.position.set(0, floor + 0.01, 0);
    stage.scene.add(this.board, shade);
    this.ghost = new Mesh(this.geometry, new MeshStandardMaterial({ transparent: true, opacity: 0.75, roughness: 0.3 }));
    this.ghost.visible = false;
    this.board.add(this.ghost);
    stage.onLayout = (portrait) => this.layout(portrait);
  }

  private layout(portrait: boolean) {
    this.portrait = portrait;
    this.scenery.place(portrait ? { lantern: [-6.6, -6], plate: [0, 6.2], cup: [6.4, -6] } : { lantern: [-12.4, -2], plate: [-11.4, 4.4], cup: [12, 1.4] }, portrait ? 0.4 : -0.3);
    const top = foot + height + 1.7;
    this.stage.points = [[-halfWidth - 0.6, top, 0], [halfWidth + 0.6, top, 0], [-halfWidth - 0.6, floor, 3.2], [halfWidth + 0.6, floor, 3.2]].map(([x, y, z]) => new Vector3(x, y, z));
  }

  dress(cloth: Cloth, finish: Finish) {
    for (const paint of this.paints) Object.assign(paint, { roughness: finish.roughness + 0.08, metalness: finish.metalness });
    this.scenery.dress(cloth);
  }

  private spot(at: number) {
    return new Vector3(((at % columns) - (columns - 1) / 2) * cell, foot + (Math.floor(at / columns) + 0.5) * cell + 0.25, 0);
  }

  private disc(at: number, owner: number) {
    const mesh = new Mesh(this.geometry, this.paints[owner]);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.copy(this.spot(at));
    this.board.add(mesh);
    this.discs.set(at, mesh);
    return mesh;
  }

  show(cells: number[], line: number[] = []) {
    for (const mesh of this.discs.values()) this.board.remove(mesh);
    this.discs.clear();
    cells.forEach((owner, at) => owner !== empty && this.disc(at, owner));
    this.mark(line);
    this.aim();
    this.stage.redraw(true);
  }

  aim(column?: number, owner = 0) {
    this.ghost.visible = column !== undefined;
    if (column !== undefined) {
      this.ghost.position.copy(this.spot(column)).setY(foot + height + 0.75);
      (this.ghost.material as MeshStandardMaterial).color.set(shades[owner].hex);
    }
    this.stage.redraw();
  }

  async drop(at: number, owner: number, onLand: (strength: number) => void) {
    this.aim();
    const mesh = this.disc(at, owner);
    const end = mesh.position.y;
    const start = foot + height + 1;
    const fall = start - end;
    const time = Math.sqrt(fall / 42);
    const bounces = [{ from: 0, long: time, high: 0 }, { from: time, long: time * 0.62, high: fall * 0.07 }, { from: time * 1.62, long: time * 0.3, high: fall * 0.016 }];
    const total = time * 1.92;
    const heard = new Set<number>();
    await this.stage.animate(calm() ? 1 : total * 1000, (t) => {
      const now = t * total;
      const at = bounces.findLast(({ from }) => now >= from)!;
      const part = Math.min(1, (now - at.from) / at.long);
      mesh.position.y = at.high === 0 ? start - fall * part * part : end + at.high * 4 * part * (1 - part);
      mesh.rotation.z = (1 - t) * 0.5;
      const hits = bounces.indexOf(at) + (t === 1 ? 1 : 0);
      for (let i = 1; i <= hits; i++) {
        if (heard.has(i)) continue;
        heard.add(i);
        onLand([0, 0.9, 0.35, 0.14][i]);
      }
    });
    mesh.position.y = end;
    mesh.rotation.z = 0;
  }

  mark(line: number[]) {
    for (const ring of this.shades.splice(0)) this.board.remove(ring);
    for (const at of line) {
      const ring = new Mesh(new CylinderGeometry(0.3, 0.3, 0.06, 32).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: new Color("#fff8e8"), toneMapped: false }));
      ring.position.copy(this.spot(at)).setZ(0.2);
      this.board.add(ring);
      this.shades.push(ring);
    }
    this.stage.redraw();
  }

  async cheer(line: number[]) {
    this.mark(line);
    const discs = line.map((at) => this.discs.get(at)!);
    for (const at of line) this.scenery.burst(this.spot(at).setZ(1), ["#fff3d6", "#f2b233"], 14, 0.7);
    await this.stage.animate(700, (t) => {
      for (const disc of discs) disc.rotation.y = calm() ? 0 : t * Math.PI * 2;
    });
  }

  celebrate() {
    void this.scenery.celebrate({ at: new Vector3(0, 6, 2), spin: false });
  }

  pick(ray: Raycaster): number | undefined {
    const at = new Vector3();
    if (!ray.ray.intersectPlane(new Plane(new Vector3(0, 0, 1), 0), at)) return undefined;
    if (Math.abs(at.x) > halfWidth || at.y < floor || at.y > foot + height + 2.4) return undefined;
    return Math.max(0, Math.min(columns - 1, Math.floor(at.x / cell + columns / 2)));
  }
}
