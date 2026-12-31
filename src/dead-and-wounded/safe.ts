import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  type Raycaster,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { indigo } from "../palette.ts";
import type { Cloth, Finish } from "../profile.ts";
import { floor, Scenery } from "../stage/scenery.ts";
import { calm, easeInOut, easeOut, type Stage } from "../stage/stage.ts";
import { canvas, glowTexture, shadowTexture, texture, woodTexture } from "../stage/textures.ts";
import type { Answer } from "./rules.ts";
import { font, Slate, slateSize } from "./slate.ts";

export type Dial = number | undefined;
type Wheel = { group: Group; angle: number; spin: number };
type Bulb = { group: Group; glass: MeshStandardMaterial; halo: Sprite };

const cells = 11;
const step = (Math.PI * 2) / cells;
const facing = 1.02;
const radius = 2.45;
const wide = 2.3;
const pitch = 2.62;
const deck = 0.95;
const box = { width: 12.6, depth: 8.4 };
const lights = { dead: "#ff2f14", wounded: "#ff9100" };

function drumTexture() {
  const size = 2048;
  const cell = size / cells;
  return texture(
    canvas(size, (context) => {
      const shine = context.createLinearGradient(0, 0, 0, size);
      for (const [at, colour] of [[0, "#cbb996"], [0.06, "#f4ead4"], [0.94, "#f4ead4"], [1, "#cbb996"]] as const) shine.addColorStop(at, colour);
      context.fillStyle = shine;
      context.fillRect(0, 0, size, size);
      context.textAlign = "center";
      context.textBaseline = "middle";
      for (let i = 0; i < cells; i++) {
        context.fillStyle = "#bda981";
        context.fillRect(i * cell - 2, 0, 4, size);
        context.save();
        context.translate((i + 0.5) * cell, size / 2);
        context.scale(1, size / (cells * cell * (wide / (Math.PI * 2 * radius))));
        context.rotate(Math.PI / 2);
        context.fillStyle = i === 0 ? "#b59a63" : indigo;
        context.font = `800 172px ${font}`;
        if (i === 0) context.fillRect(-34, -8, 68, 16);
        else context.fillText(String(i - 1), 0, 10);
        context.restore();
      }
    }),
  );
}

export class Safe {
  readonly scenery: Scenery;
  onClick: () => void = () => {};
  private readonly stage: Stage;
  private readonly holder = new Group();
  private readonly works = new Group();
  private readonly wheels: Wheel[] = [];
  private readonly bulbs: Bulb[] = [];
  private readonly slates: Slate[];
  private readonly drum = new MeshStandardMaterial({ roughness: 0.3, envMapIntensity: 0.9 });
  private readonly plate = canvas(512, () => {});
  private readonly plateMap = texture(this.plate);
  private length = 4;
  private stacked = false;
  private closeUp = false;
  private slot!: Mesh;
  private rods: Mesh[] = [];
  private rims: Mesh[] = [];

  constructor(stage: Stage) {
    this.stage = stage;
    this.scenery = new Scenery(stage);
    const wood = new MeshStandardMaterial({ map: woodTexture(), roughness: 0.42 });
    const brass = new MeshStandardMaterial({ color: "#c08a35", roughness: 0.28, metalness: 0.9, envMapIntensity: 1.7 });
    this.slates = [new Slate(wood), new Slate(wood)];
    this.build(wood, brass);
    stage.scene.add(this.holder, ...this.slates.map(({ group }) => group));
    for (const { group } of this.slates) group.position.y = floor;
    stage.onLayout = (portrait, shape) => this.layout(portrait || shape < 1.4);
  }

  async letter() {
    await document.fonts.load(`800 100px ${font}`, "0123456789").catch(() => {});
    this.drum.map = drumTexture();
    this.drum.needsUpdate = true;
  }

  private build(wood: MeshStandardMaterial, brass: MeshStandardMaterial) {
    const add = (parent: Group, mesh: Mesh, [x, y, z]: number[], casts = true) => {
      mesh.position.set(x, y, z);
      mesh.castShadow = casts;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const lie = (mesh: Mesh) => {
      mesh.rotation.x = -Math.PI / 2;
      return mesh;
    };
    const flatBasic = (options: object) => new MeshBasicMaterial({ transparent: true, depthWrite: false, ...options });
    add(this.holder, lie(new Mesh(new PlaneGeometry(box.width * 1.3, box.depth * 1.4), flatBasic({ map: shadowTexture(), opacity: 0.85 }))), [0.3, floor + 0.01, 0.4], false);
    const height = deck - floor;
    add(this.holder, new Mesh(new RoundedBoxGeometry(box.width, height, box.depth, 4, 0.28), wood), [0, floor + height / 2, 0]);
    this.holder.add(this.works);
    this.works.position.z = -0.85;
    this.slot = add(this.works, lie(new Mesh(new PlaneGeometry(1, 5.1), new MeshStandardMaterial({ color: "#150a05", roughness: 1 }))), [0, deck + 0.012, 0], false);

    const face = new CylinderGeometry(radius, radius, wide, 88, 1, true);
    const rim = new CylinderGeometry(radius + 0.2, radius + 0.2, 0.24, 72);
    for (const geometry of [face, rim]) geometry.rotateZ(Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const group = new Group();
      add(group, new Mesh(face, this.drum), [0, 0, 0]);
      group.position.y = 0.35;
      this.works.add(group);
      this.wheels.push({ group, angle: step / 2 - facing, spin: 0 });
    }
    for (let i = 0; i < 5; i++) this.rims.push(add(this.works, new Mesh(rim, brass), [0, 0.35, 0]));
    for (const edge of [-0.5, 0.5]) {
      const rod = new Mesh(new CylinderGeometry(0.075, 0.075, 1, 14).rotateZ(Math.PI / 2), brass);
      const angle = facing + edge * step * 1.04;
      this.rods.push(add(this.works, rod, [0, 0.35 + Math.sin(angle) * (radius + 0.2), Math.cos(angle) * (radius + 0.2)]));
    }

    const front = 3.15;
    const label = add(this.holder, lie(new Mesh(new PlaneGeometry(5.7, 1.05), new MeshStandardMaterial({ map: this.plateMap, roughness: 0.36, metalness: 0.75, envMapIntensity: 1.6 }))), [-2.85, deck + 0.075, front], false);
    label.renderOrder = 1;
    add(this.holder, new Mesh(new RoundedBoxGeometry(5.9, 0.12, 1.25, 2, 0.05), brass), [-2.85, deck, front]);
    const halo = glowTexture();
    for (let i = 0; i < 4; i++) {
      const group = new Group();
      const glass = new MeshStandardMaterial({ color: "#3a3230", roughness: 0.12, emissive: "#000000" });
      add(group, new Mesh(new SphereGeometry(0.36, 28, 20), glass), [0, 0.2, 0]);
      add(group, new Mesh(new TorusGeometry(0.38, 0.11, 12, 36).rotateX(Math.PI / 2), brass), [0, 0.05, 0]);
      const glow = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, opacity: 0, fog: false }));
      glow.scale.setScalar(3.4);
      glow.position.y = 0.3;
      group.add(glow);
      group.position.set(1.4 + i * 1.25, deck, front);
      this.holder.add(group);
      this.bulbs.push({ group, glass, halo: glow });
    }
  }

  frameBox(closeUp: boolean) {
    this.closeUp = closeUp;
    this.layout(this.stacked);
  }

  private layout(stacked: boolean) {
    this.stacked = stacked;
    const { width, depth } = slateSize;
    const at = stacked
      ? { box: [0, 5.4], slates: [[-width / 2 - 0.25, -4], [width / 2 + 0.25, -4]] }
      : { box: [0, 0.6], slates: [[-box.width / 2 - width / 2 - 0.7, 0], [box.width / 2 + width / 2 + 0.7, 0]] };
    this.holder.position.set(at.box[0], 0, at.box[1]);
    this.slates.forEach(({ group }, i) => {
      group.position.set(at.slates[i][0], floor, at.slates[i][1]);
      group.rotation.y = stacked ? 0 : i === 0 ? 0.05 : -0.05;
    });
    this.scenery.place(
      stacked ? { lantern: [-5.6, -11.6], plate: [0.2, -11.4], cup: [5.4, -11.5] } : { lantern: [-3.9, -6.6], plate: [0.3, -6.7], cup: [4.2, -6.7] },
      stacked ? 0.5 : -0.2,
    );
    const [halfBox, z] = [box.width / 2, at.box[1]];
    const edge = Math.abs(at.slates[0][0]) + width / 2;
    const corners = this.closeUp
      ? [[-halfBox, 2.6, z - 3.4], [halfBox, 2.6, z - 3.4], [-halfBox, floor, z + box.depth / 2], [halfBox, floor, z + box.depth / 2]]
      : stacked
        ? [[-edge, 0, -4 - depth / 2], [edge, 0, -4 - depth / 2], [-edge, 0, z + box.depth / 2], [edge, 0, z + box.depth / 2]]
        : [[-edge, 0, -depth / 2], [edge, 0, -depth / 2], [-edge, 0, depth / 2], [edge, 0, depth / 2], [0, 3, z - 1.6], [0, floor, z + box.depth / 2]];
    this.stage.points = corners.map(([x, y, depthAt]) => new Vector3(x, y, depthAt));
  }

  dress(cloth: Cloth, finish: Finish) {
    Object.assign(this.drum, { roughness: finish.roughness + 0.08, metalness: finish.metalness * 0.7 });
    this.scenery.dress(cloth);
  }

  setLength(length: number) {
    this.length = length;
    const span = length * pitch;
    this.wheels.forEach(({ group }, i) => {
      group.visible = i < length;
      group.position.x = (i + 0.5) * pitch - span / 2;
    });
    this.rims.forEach((rim, i) => {
      rim.visible = i <= length;
      rim.position.x = i * pitch - span / 2;
    });
    for (const rod of this.rods) rod.scale.x = span + 0.5;
    this.slot.scale.x = span + 0.55;
    this.bulbs.forEach(({ group }, i) => {
      group.visible = i < length;
      group.position.x = 3.28 + (i - (length - 1) / 2) * 1.25;
    });
    this.stage.redraw(true);
  }

  label(text: string) {
    const context = this.plate.getContext("2d")!;
    context.fillStyle = "#d3a04c";
    context.fillRect(0, 0, 512, 512);
    context.save();
    context.translate(256, 256);
    context.scale(1, 5.7 / 1.05);
    context.font = `800 47px ${font}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#fff0c4";
    context.fillText(text, 0, 3.4, 480);
    context.fillStyle = "#3b1f08";
    context.fillText(text, 0, 2, 480);
    context.restore();
    this.plateMap.needsUpdate = true;
    this.stage.redraw();
  }

  write(slate: number, content: Parameters<Slate["write"]>[0]) {
    this.slates[slate].write(content);
    this.stage.redraw();
  }

  async dial(digits: Dial[], turns = 0) {
    await Promise.all(this.wheels.slice(0, this.length).map((wheel, i) => this.turn(wheel, digits[i], turns, i)));
  }

  private turn(wheel: Wheel, digit: Dial, turns: number, i: number): Promise<void> | undefined {
    const full = Math.PI * 2;
    const goal = ((digit ?? -1) + 1.5) * step - facing;
    const from = wheel.angle;
    const gap = goal - from - Math.round((goal - from) / full) * full + turns * full;
    const spin = ++wheel.spin;
    if (Math.abs(gap) < 0.001) return;
    let passed = 0;
    const duration = calm() ? 1 : turns ? 900 + i * 170 : 170 + Math.abs(gap) * 95;
    return this.stage.animate(duration, (t) => {
      if (spin !== wheel.spin) return;
      wheel.angle = from + gap * (turns ? easeInOut(t) : easeOut(t));
      wheel.group.rotation.x = wheel.angle;
      const cell = Math.floor(Math.abs(wheel.angle - from) / step + 0.4);
      if (cell > passed) this.onClick();
      passed = Math.max(cell, passed);
    });
  }

  async light(result: Answer | undefined, onLit: (kind: keyof typeof lights) => void = () => {}) {
    const kinds = result ? ([...Array(result.dead).fill("dead"), ...Array(result.wounded).fill("wounded")] as (keyof typeof lights)[]) : [];
    if (!result) {
      for (const { glass, halo } of this.bulbs) {
        glass.color.set("#3a3230");
        glass.emissive.set("#000000");
        halo.material.opacity = 0;
      }
      this.stage.redraw();
      return;
    }
    for (const [i, kind] of kinds.entries()) {
      const { group, glass, halo } = this.bulbs[i];
      const colour = new Color(lights[kind]);
      glass.color.copy(colour);
      glass.emissive.copy(colour);
      halo.material.color.copy(colour);
      onLit(kind);
      await this.stage.animate(260, (t) => {
        glass.emissiveIntensity = (kind === "dead" ? 0.55 : 0.3) + Math.sin(t * Math.PI) * 1.6;
        halo.material.opacity = 0.45 + Math.sin(t * Math.PI) * 0.5;
        group.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.22);
      });
    }
  }

  crack() {
    this.stage.shake(0.25);
    void this.scenery.celebrate({ at: this.holder.position.clone().setY(3), spin: false });
  }

  pick(ray: Raycaster): number | undefined {
    const shown = this.wheels.slice(0, this.length);
    const hit = ray.intersectObjects(shown.map(({ group }) => group))[0];
    const at = shown.findIndex(({ group }) => group === hit?.object.parent);
    return at === -1 ? undefined : at;
  }
}
