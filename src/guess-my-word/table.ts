import { BufferAttribute, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Cloth, Finish } from "../profile.ts";
import { floor, Scenery } from "../stage/scenery.ts";
import { calm, easeInOut, type Stage } from "../stage/stage.ts";
import { canvas, grain, texture, woodTexture } from "../stage/textures.ts";
import { alphabet, gap } from "./rules.ts";

const [wide, tall, thick, step] = [1.75, 2.15, 0.36, 1.9];
const most = 7;
const blank = 26;
const sheet = 6;
const font = '"Gabarito Variable", system-ui, sans-serif';
type Tile = { group: Group; face: Mesh; letter: string; shown: boolean };
type Rack = { group: Group; tiles: Tile[]; shelf: Mesh };
export type Held = { letters: string; seen: string; own: boolean };

function letterMap() {
  return texture(canvas(1536, (context, n) => {
    grain(context, n, "#f1dfbd", "#b98d55", "#fff6df", 420, 5);
    const cell = n / sheet;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `900 ${cell * 0.74}px ${font}`;
    context.fillStyle = "#17255a";
    [...alphabet, "?"].forEach((letter, i) => context.fillText(letter, ((i % sheet) + 0.5) * cell, (Math.floor(i / sheet) + 0.55) * cell));
  }));
}

function facePlane(at: number) {
  const plane = new PlaneGeometry(wide - 0.2, tall - 0.2);
  const uv = plane.attributes.uv as BufferAttribute;
  const squash = (tall - 0.2) / (wide - 0.2);
  const trim = (1 - 1 / squash) / 2;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ((at % sheet) + trim + uv.getX(i) * (1 - trim * 2)) / sheet, 1 - (Math.floor(at / sheet) + 1 - uv.getY(i)) / sheet);
  return plane;
}

export class Table {
  readonly scenery: Scenery;
  private readonly stage: Stage;
  private readonly planes = Array.from({ length: 27 }, (_, i) => facePlane(i));
  private readonly plain = new MeshStandardMaterial({ roughness: 0.5, emissive: "#ffffff", emissiveIntensity: 0.42 });
  private readonly found = new MeshStandardMaterial({ color: "#ffb52e", roughness: 0.42, emissive: "#ffb52e", emissiveIntensity: 0.62 });
  private readonly body = new MeshStandardMaterial({ color: "#e6cfa4", roughness: 0.48, emissive: "#e6cfa4", emissiveIntensity: 0.22 });
  private readonly backing = new MeshStandardMaterial({ color: "#3049a0", roughness: 0.4 });
  private readonly racks: [Rack, Rack];
  private length = 5;

  constructor(stage: Stage) {
    this.stage = stage;
    stage.rests = [0.8, 0.7];
    this.scenery = new Scenery(stage);
    this.print();
    const wood = new MeshStandardMaterial({ map: woodTexture(), roughness: 0.4 });
    this.racks = [this.rack(wood), this.rack(wood)];
    void document.fonts.load(`900 100px ${font}`, "A").catch(() => {}).then(() => {
      this.print();
      stage.redraw();
    });
    stage.onLayout = (portrait) => this.layout(portrait);
  }

  private print() {
    this.plain.map?.dispose();
    const map = letterMap();
    for (const paint of [this.plain, this.found]) paint.map = paint.emissiveMap = map;
  }

  private rack(wood: MeshStandardMaterial): Rack {
    const group = new Group();
    const box = new RoundedBoxGeometry(wide, tall, thick, 3, 0.09);
    const lid = new RoundedBoxGeometry(wide - 0.12, tall - 0.12, 0.06, 2, 0.02);
    const tiles = Array.from({ length: most }, (): Tile => {
      const tile = new Group();
      const body = new Mesh(box, this.body);
      const behind = new Mesh(lid, this.backing);
      behind.position.z = -thick / 2;
      const query = new Mesh(this.planes[blank], this.found);
      query.rotation.y = Math.PI;
      query.position.z = -thick / 2 - 0.035;
      query.scale.setScalar(0.72);
      const face = new Mesh(this.planes[0], this.plain);
      face.position.z = thick / 2 + 0.004;
      body.castShadow = body.receiveShadow = face.receiveShadow = true;
      tile.add(body, behind, query, face);
      group.add(tile);
      return { group: tile, face, letter: gap, shown: false };
    });
    const shelf = new Mesh(new RoundedBoxGeometry(1, 0.5, 1.7, 3, 0.14), wood);
    const lip = new Mesh(new RoundedBoxGeometry(1, 0.42, 0.26, 3, 0.1), wood);
    lip.position.set(0, 0.36, 0.72);
    shelf.add(lip);
    shelf.position.y = floor + 0.25;
    for (const mesh of [shelf, lip]) mesh.castShadow = mesh.receiveShadow = true;
    group.add(shelf);
    this.stage.scene.add(group);
    return { group, tiles, shelf };
  }

  private layout(portrait: boolean) {
    this.scenery.place(portrait ? { lantern: [-5.6, -7.4], plate: [0, -8.4], cup: [5.6, -7.4] } : { lantern: [-9.6, -3.6], plate: [-9.4, 4.4], cup: [9.8, 2.6] }, portrait ? 0.4 : -0.3);
    const [theirs, mine] = this.racks;
    theirs.group.position.set(0, 0, -2.4);
    mine.group.position.set(0, floor * (1 - 0.74), 3.8);
    mine.group.scale.setScalar(0.74);
    const reach = (this.length * step) / 2 + 0.3;
    this.stage.points = [[-reach, 2.6, -2.4], [reach, 2.6, -2.4], [-reach, floor, 5], [reach, floor, 5]].map(([x, y, z]) => new Vector3(x, y, z));
  }

  dress(cloth: Cloth, finish: Finish) {
    Object.assign(this.body, { roughness: finish.roughness + 0.15, metalness: finish.metalness * 0.5 });
    this.scenery.dress(cloth);
  }

  private set(tile: Tile, letter: string, shown: boolean, found: boolean) {
    Object.assign(tile, { letter, shown });
    if (letter !== gap) tile.face.geometry = this.planes[alphabet.indexOf(letter)];
    tile.face.visible = letter !== gap;
    tile.face.material = found ? this.found : this.plain;
    tile.group.rotation.set(-0.3, shown ? 0 : Math.PI, 0);
    tile.group.position.y = floor + 0.5 + tall / 2;
  }

  show(theirs: Held, mine: Held) {
    this.length = theirs.seen.length;
    [theirs, mine].forEach(({ letters, seen, own }, r) => {
      const { tiles, shelf } = this.racks[r];
      shelf.scale.x = this.length * step + 0.5;
      tiles.forEach((tile, i) => {
        tile.group.visible = i < this.length;
        tile.group.position.x = (i - (this.length - 1) / 2) * step;
        const found = seen[i] !== undefined && seen[i] !== gap;
        const letter = found ? seen[i] : own ? (letters[i] ?? gap) : gap;
        this.set(tile, letter, own || found, found);
      });
    });
    this.stage.redraw(true);
    this.stage.onLayout(this.stage.camera.aspect < 1.05, 1);
    this.stage.frame();
  }

  async reveal(rack: 0 | 1, at: number[], letter: string, heard: () => void) {
    for (const i of at) {
      const tile = this.racks[rack].tiles[i];
      const from = tile.shown ? 0 : Math.PI;
      const rest = floor + 0.5 + tall / 2;
      heard();
      let turned = false;
      await this.stage.animate(calm() ? 1 : 420, (t) => {
        if (t >= 0.5 && !turned) {
          turned = true;
          this.set(tile, letter, true, true);
        }
        tile.group.rotation.y = from === 0 ? easeInOut(t) * Math.PI * 2 : from * (1 - easeInOut(t));
        tile.group.position.y = rest + Math.sin(t * Math.PI) * 1.1;
      });
    }
  }

  async miss(rack: 0 | 1) {
    const { group } = this.racks[rack];
    const x = group.position.x;
    await this.stage.animate(calm() ? 1 : 300, (t) => {
      group.position.x = x + Math.sin(t * Math.PI * 5) * 0.16 * (1 - t);
    });
    group.position.x = x;
  }

  celebrate() {
    void this.scenery.celebrate({ at: new Vector3(0, 2, -2), spin: false });
  }
}
