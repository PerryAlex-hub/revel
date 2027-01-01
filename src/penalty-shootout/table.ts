import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  type Raycaster,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
} from "three";
import { colours } from "../palette.ts";
import type { Cloth, Finish } from "../profile.ts";
import { Confetti } from "../stage/confetti.ts";
import { random } from "../stage/random.ts";
import { calm, easeInOut, easeOut, type Stage } from "../stage/stage.ts";
import { canvas, glowTexture, normals, shadowTexture, texture } from "../stage/textures.ts";
import { between, cheer, Figure, held, landed, moved, type Pose, reach, ready, run, sorry, stand, swingBack, swingThrough } from "./figure.ts";
import { ballSize, bar, depth, far, type Flight, half, perSecond, type Spot } from "./flight.ts";
import type { Kick } from "./rules.ts";

export type Side = "kicker" | "keeper";
const line = far + 0.18;
const slowly = 1.25;
const shirts = [colours[3].hex, colours[0].hex];
const keeperShirts = [colours[2].hex, colours[1].hex];

const grass = () => {
  const blades = canvas(1024, (context, n) => {
    const next = random(5);
    context.fillStyle = "#2c6b2b";
    context.fillRect(0, 0, n, n);
    for (let i = 0; i < 26000; i++) {
      const light = next();
      context.strokeStyle = light > 0.55 ? `rgb(${92 + light * 50} ${150 + light * 50} ${58} / 0.34)` : `rgb(14 52 20 / 0.36)`;
      context.lineWidth = 1 + next() * 1.6;
      const [x, y, lean, long] = [next() * n, next() * n, (next() - 0.5) * 9, 6 + next() * 13];
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + lean, y - long);
      context.stroke();
    }
  });
  return { map: texture(blades), normalMap: texture(normals(blades, 2.2), { colour: false }) };
};

const stripes = () =>
  texture(canvas(256, (context, n) => {
    context.fillStyle = "#fff";
    context.fillRect(0, 0, n, n);
    context.fillStyle = "#b9c9b4";
    context.fillRect(0, 0, n, n / 2);
  }));

const netting = () =>
  texture(canvas(128, (context, n) => {
    context.strokeStyle = "#fff";
    context.lineWidth = 7;
    context.strokeRect(0, 0, n, n);
  }));

const footballSkin = () => {
  const golden = (1 + Math.sqrt(5)) / 2;
  const corners: Vector3[] = [];
  for (const a of [-1, 1]) for (const b of [-golden, golden]) corners.push(new Vector3(0, a, b), new Vector3(a, b, 0), new Vector3(b, 0, a));
  for (const corner of corners) corner.normalize();
  const faces: Vector3[] = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
    const [a, b, c] = [corners[i], corners[j], corners[k]];
    if (a.dot(b) > 0.4 && b.dot(c) > 0.4 && a.dot(c) > 0.4) faces.push(new Vector3().add(a).add(b).add(c).normalize());
  }
  const centres = [...corners.map((at) => at.multiplyScalar(1 / 2.327)), ...faces.map((at) => at.multiplyScalar(1 / 2.267))];
  return texture(canvas(512, (context, n) => {
    const image = context.createImageData(n, n);
    const pixels = new Uint32Array(image.data.buffer);
    for (let v = 0; v < n; v++) {
      const [high, wide] = [Math.cos(((v + 0.5) / n) * Math.PI), Math.sin(((v + 0.5) / n) * Math.PI)];
      for (let u = 0; u < n; u++) {
        const angle = (u / n) * Math.PI * 2;
        const [x, z] = [-Math.cos(angle) * wide, Math.sin(angle) * wide];
        let [best, second, which] = [0, 0, 0];
        for (let i = 0; i < 32; i++) {
          const near = centres[i].x * x + centres[i].y * high + centres[i].z * z;
          if (near > best) [second, best, which] = [best, near, i];
          else if (near > second) second = near;
        }
        const seam = best - second < 0.0042;
        pixels[v * n + u] = seam ? 0xff55504c : which < 12 ? 0xff1f1a18 : 0xfff6f8fa;
      }
    }
    context.putImageData(image, 0, 0);
  }));
};

const jersey = (colour: string, number: number, { line: trim }: Cloth) =>
  texture(canvas(512, (context, n) => {
    context.fillStyle = colour;
    context.fillRect(0, 0, n, n);
    context.strokeStyle = trim;
    context.globalAlpha = 0.3;
    context.lineWidth = 3;
    for (let x = 0; x < 8; x++) for (let ring = 1; ring < 5; ring++) {
      context.beginPath();
      context.arc((x + 0.5) * (n / 8), n, ring * 15, 0, 7);
      context.stroke();
    }
    context.globalAlpha = 1;
    context.fillStyle = "#fff8ea";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `900 ${n * 0.3}px "Gabarito Variable", system-ui, sans-serif`;
    context.save();
    context.translate(n / 2, n * 0.47);
    context.scale(0.62, 1);
    context.fillText(String(number), 0, 0);
    context.restore();
  }));

const ringSkin = (colour: string) =>
  texture(canvas(128, (context, n) => {
    context.strokeStyle = colour;
    context.lineWidth = 9;
    context.beginPath();
    context.arc(n / 2, n / 2, n * 0.4, 0, 7);
    context.stroke();
    context.fillStyle = colour;
    context.beginPath();
    context.arc(n / 2, n / 2, n * 0.07, 0, 7);
    context.fill();
  }));

export class Table {
  onSound: (sound: "kick" | "goal" | "saved" | "post" | "wide" | "step") => void = () => {};
  private readonly stage: Stage;
  private readonly confetti: Confetti;
  private readonly ball: Mesh;
  private readonly ballPaint = new MeshStandardMaterial({ map: footballSkin(), roughness: 0.3, envMapIntensity: 1.2 });
  private readonly blob: Mesh;
  private readonly figures: Figure[] = ["#7a4a2c", "#5a3520"].map((tone) => new Figure(tone));
  private readonly boards = new MeshStandardMaterial({ roughness: 0.5, emissive: "#ffffff", emissiveIntensity: 0.55 });
  private readonly marks: Mesh[] = [];
  private readonly aims: Mesh;
  private readonly net: Mesh;
  private readonly netRest: Float32Array;
  private readonly behind = new Group();
  private readonly opposite = new Group();
  private readonly fans: InstancedMesh[] = [];
  private readonly flashes: Points;
  private side: Side = "kicker";
  private portrait = true;
  private kicker = 0;
  private idle = 0;
  private party?: ReturnType<typeof setInterval>;
  private zoom = 0;

  constructor(stage: Stage) {
    this.stage = stage;
    this.confetti = new Confetti(stage);
    const { scene, lamp, camera } = stage;
    camera.near = 0.3;
    camera.far = 140;
    lamp.color.set("#f3f5ff");
    lamp.intensity = 3.4;
    lamp.position.set(-13, 21, 6);
    lamp.target.position.set(0, 0, -6);
    Object.assign(lamp.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 5, far: 46 });
    lamp.shadow.normalBias = 0.02;
    lamp.shadow.camera.updateProjectionMatrix();
    scene.add(lamp.target);

    const flat = (wide: number, long: number, x: number, high: number, z: number, material: Mesh["material"], to: Group | typeof scene = scene) => {
      const mesh = new Mesh(new PlaneGeometry(wide, long), material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, high, z);
      mesh.receiveShadow = true;
      to.add(mesh);
      return mesh;
    };
    const turf = grass();
    turf.map.repeat.set(36, 36);
    turf.normalMap.repeat.set(36, 36);
    flat(90, 90, 0, 0, 6, new MeshStandardMaterial({ ...turf, roughness: 0.95, envMapIntensity: 0.35 }));
    const mown = stripes();
    mown.repeat.set(1, 8);
    flat(90, 88, 0, 0.003, 0, new MeshBasicMaterial({ map: mown, transparent: true, opacity: 0.16, depthWrite: false, color: "#dff5cf" }));
    const chalk = new MeshStandardMaterial({ color: "#eef3ea", roughness: 1, transparent: true, opacity: 0.86, depthWrite: false });
    const paint = (wide: number, long: number, x: number, z: number) => (flat(wide, long, x, 0.008, z, chalk).renderOrder = 1);
    paint(70, 0.12, 0, far);
    paint(18.3, 0.12, 0, far + 5.5);
    paint(40.3, 0.12, 0, far + 16.5);
    for (const side of [-1, 1]) {
      paint(0.12, 5.5, side * 9.15, far + 2.75);
      paint(0.12, 16.5, side * 20.15, far + 8.25);
    }
    const spot = new Mesh(new CylinderGeometry(0.11, 0.11, 0.004, 24), chalk);
    spot.position.y = 0.008;
    scene.add(spot);

    const white = new MeshStandardMaterial({ color: "#fbfcff", roughness: 0.28, emissive: "#ffffff", emissiveIntensity: 0.12 });
    const pole = (from: Vector3, to: Vector3, thick: number) => {
      const mesh = new Mesh(new CylinderGeometry(thick, thick, from.distanceTo(to) + thick, 18), white);
      mesh.position.copy(from).lerp(to, 0.5);
      mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize());
      mesh.castShadow = true;
      scene.add(mesh);
    };
    const [wide, tall, back] = [half + 0.06, bar + 0.06, far - depth];
    pole(new Vector3(-wide, tall, far), new Vector3(wide, tall, far), 0.06);
    for (const side of [-wide, wide]) {
      pole(new Vector3(side, 0, far), new Vector3(side, tall, far), 0.06);
      pole(new Vector3(side, 0.02, far), new Vector3(side, 0.02, back), 0.025);
      pole(new Vector3(side, 0, back), new Vector3(side, tall, back), 0.02);
      pole(new Vector3(side, tall, far), new Vector3(side, tall, back), 0.02);
    }
    const mesh = netting();
    const string = (across: number, up: number) => {
      const map = mesh.clone();
      map.repeat.set(across / 0.14, up / 0.14);
      return new MeshBasicMaterial({ map, alphaMap: map, transparent: true, opacity: 0.5, side: DoubleSide, depthWrite: false, color: "#dfe6f5" });
    };
    this.net = new Mesh(new PlaneGeometry(wide * 2, tall, 36, 14), string(wide * 2, tall));
    this.net.position.set(0, tall / 2, back);
    const shape = this.net.geometry.attributes.position as BufferAttribute;
    shape.setUsage(DynamicDrawUsage);
    this.netRest = shape.array.slice() as Float32Array;
    scene.add(this.net);
    for (const side of [-wide, wide]) {
      const edge = new Mesh(new PlaneGeometry(depth, tall), string(depth, tall));
      edge.rotation.y = Math.PI / 2;
      edge.position.set(side, tall / 2, far - depth / 2);
      scene.add(edge);
    }
    flat(wide * 2, depth, 0, tall, far - depth / 2, string(wide * 2, depth)).receiveShadow = false;

    scene.add(this.behind, this.opposite);
    this.stand(this.behind, 11);
    this.stand(this.opposite, 12);
    this.behind.position.z = -22.5;
    this.opposite.position.z = 30;
    this.opposite.rotation.y = Math.PI;
    const next = random(3);
    const places = new Float32Array(90 * 3);
    for (let i = 0; i < 90; i++) places.set([(next() - 0.5) * 50, 2.5 + next() * 8, -24.5 - next() * 7], i * 3);
    const shine = new BufferGeometry();
    shine.setAttribute("position", new BufferAttribute(places, 3));
    this.flashes = new Points(shine, new PointsMaterial({ map: glowTexture(), color: "#ffffff", size: 1.5, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.flashes.visible = false;
    scene.add(this.flashes);

    for (const figure of this.figures) scene.add(figure.root);
    this.ball = new Mesh(new SphereGeometry(ballSize, 32, 24), this.ballPaint);
    this.ball.castShadow = true;
    const dark = new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
    this.blob = flat(0.42, 0.42, 0, 0.012, 0, dark);
    this.blob.renderOrder = 2;
    scene.add(this.ball);
    this.aims = new Mesh(new PlaneGeometry(0.75, 0.75), new MeshBasicMaterial({ map: ringSkin("#ffd35c"), transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: DoubleSide }));
    this.aims.renderOrder = 5;
    this.aims.visible = false;
    scene.add(this.aims);
    const old = new MeshBasicMaterial({ map: ringSkin("#ffffff"), transparent: true, opacity: 0.5, depthTest: false, depthWrite: false, toneMapped: false, side: DoubleSide });
    for (let i = 0; i < 6; i++) {
      const mark = new Mesh(new PlaneGeometry(0.34, 0.34), old);
      mark.renderOrder = 4;
      mark.visible = false;
      this.marks.push(mark);
      scene.add(mark);
    }
    stage.onLayout = (portrait) => {
      this.portrait = portrait;
      this.view();
    };
    this.setBall(0, ballSize, 0);
  }

  private stand(group: Group, seed: number) {
    const next = random(seed);
    const [rows, seats] = [13, 84];
    const concrete = new MeshStandardMaterial({ color: "#131a36", roughness: 0.95 });
    for (let row = 0; row < rows; row++) {
      const step = new Mesh(new BoxGeometry(62, 0.5, 0.95), concrete);
      step.position.set(0, 0.9 + row * 0.5, -1.4 - row * 0.9);
      group.add(step);
    }
    const front = new Mesh(new PlaneGeometry(62, 1), this.boards);
    front.position.set(0, 0.5, 0.05);
    group.add(front);
    const roof = new Mesh(new BoxGeometry(64, 0.4, 11), new MeshBasicMaterial({ color: "#0c1230" }));
    roof.position.set(0, 12.6, -8);
    group.add(roof);
    const bright = new MeshBasicMaterial({ color: new Color("#eef4ff").multiplyScalar(2.2), toneMapped: false });
    const glare = new SpriteMaterial({ map: glowTexture(), color: "#cfe0ff", blending: AdditiveBlending, transparent: true, opacity: 0.55, depthWrite: false });
    for (let i = -3; i <= 3; i++) {
      const bank = new Mesh(new BoxGeometry(3.4, 0.42, 0.2), bright);
      bank.position.set(i * 8, 12.2, -2.3);
      const glow = new Sprite(glare);
      glow.scale.set(11, 7, 1);
      glow.position.set(i * 8, 12.1, -2);
      group.add(bank, glow);
    }
    const shirt = new MeshStandardMaterial({ roughness: 0.95 });
    const body = new LatheGeometry([[0.17, -0.34], [0.185, -0.1], [0.22, 0.1], [0.225, 0.2], [0.17, 0.28], [0.06, 0.32], [0, 0.33]].map(([radius, high]) => new Vector2(radius, high)), 8);
    const skin = new MeshStandardMaterial({ roughness: 0.8 });
    const people: { at: Vector3; size: number }[] = [];
    for (let row = 0; row < rows; row++) {
      for (let seat = 0; seat < seats; seat++) {
        if (next() < 0.07) continue;
        people.push({ at: new Vector3((seat - seats / 2 + 0.5 + (next() - 0.5) * 0.3) * 0.72, 1.58 + row * 0.5, -1.35 - row * 0.9 + (next() - 0.5) * 0.15), size: 0.9 + next() * 0.22 });
      }
    }
    const palette = [...colours.map(({ hex }) => hex), "#cfc8ba", "#27345f", "#27345f", "#17255a", "#17255a", "#22283c", "#22283c", "#5d2637"];
    const tones = ["#8a5636", "#6b4028", "#9c6743", "#543320", "#b98259"];
    const colour = new Color();
    for (let part = 0; part < 3; part++) {
      const mine = people.filter((_, i) => i % 3 === part);
      const bodies = new InstancedMesh(body, shirt, mine.length);
      const heads = new InstancedMesh(new SphereGeometry(0.125, 7, 6), skin, mine.length);
      mine.forEach(({ at, size }, i) => {
        bodies.setMatrixAt(i, new Matrix4().compose(at, new Quaternion(), new Vector3(size * (1 + next() * 0.15), size, size * 0.62)));
        heads.setMatrixAt(i, new Matrix4().compose(at.clone().add(new Vector3((next() - 0.5) * 0.06, 0.47 * size, 0.02)), new Quaternion(), new Vector3(size, size * 1.15, size)));
        bodies.setColorAt(i, colour.set(palette[Math.floor(next() * palette.length)]).multiplyScalar(0.3 + next() * 0.45));
        heads.setColorAt(i, colour.set(tones[Math.floor(next() * tones.length)]));
      });
      this.fans.push(bodies, heads);
      group.add(bodies, heads);
    }
  }

  dress(cloth: Cloth, finish: Finish) {
    this.boards.map?.dispose();
    const wide = texture(canvas(1024, (context, n) => {
      context.fillStyle = cloth.ground;
      context.fillRect(0, 0, n, n);
      context.strokeStyle = cloth.line;
      context.globalAlpha = 0.55;
      for (const x of [0, n / 2, n]) for (let ring = 1; ring < 9; ring++) {
        context.lineWidth = ring % 2 ? 8 : 3;
        context.beginPath();
        context.ellipse(x, n, ring * 22, ring * 112, 0, 0, 7);
        context.stroke();
      }
      context.globalAlpha = 1;
      context.fillStyle = "#f7ecd8";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.scale(1, 6);
      context.font = '900 118px "Gabarito Variable", system-ui, sans-serif';
      for (const x of [n / 4, (n * 3) / 4]) context.fillText("Revel", x, n / 12);
    }));
    wide.repeat.set(10, 1);
    this.boards.map = this.boards.emissiveMap = wide;
    this.boards.needsUpdate = true;
    Object.assign(this.ballPaint, { roughness: Math.max(0.2, finish.roughness), metalness: finish.metalness * 0.5 });
    this.cloth = cloth;
    this.change(this.kicker);
    this.stage.mood(cloth.night);
    this.stage.redraw(true);
  }
  private cloth!: Cloth;

  private change(kicker: number) {
    this.kicker = kicker;
    this.figures.forEach((figure, i) => {
      const colour = i === kicker ? shirts[i] : keeperShirts[i];
      if (this.cloth) figure.wear(jersey(colour, i === kicker ? 9 : 1, this.cloth), new Color(colour), i !== kicker);
    });
  }

  private get keeper() {
    return this.figures[1 - this.kicker];
  }

  private get shooter() {
    return this.figures[this.kicker];
  }

  private view() {
    const kicking = this.side === "kicker";
    const { zoom } = this;
    const eye = kicking
      ? this.portrait ? { at: [0, 1.75, 3.5 - zoom * 3], to: [0, 1.15, far], fov: 62 - zoom * 4 } : { at: [0, 1.75, 6.4 - zoom * 4.5], to: [0, 0.5, far], fov: 33 }
      : this.portrait ? { at: [0, 2.9, far - 14.5], to: [0, 1.9, far + 4], fov: 62 } : { at: [0, 2.7, far - 11.5], to: [0, 1.1, far + 3], fov: 31 };
    this.stage.eye = { at: new Vector3(...eye.at), to: new Vector3(...eye.to), fov: eye.fov };
    this.behind.visible = kicking;
    this.opposite.visible = !kicking;
    const fog = this.stage.scene.fog as unknown as { near: number; far: number };
    [fog.near, fog.far] = [26, 110];
    this.stage.frame();
  }

  set(side: Side, kicker: number, past: Kick[] = []) {
    this.side = side;
    this.zoom = 0;
    this.change(kicker);
    this.setBall(0, ballSize, 0);
    this.ball.quaternion.set(0.2, 0.3, 0.1, 0.9).normalize();
    this.keeper.root.position.set(0, 0, line);
    this.keeper.root.rotation.y = 0;
    this.keeper.root.visible = true;
    this.keeper.pose(ready());
    this.shooter.root.visible = side === "keeper";
    this.shooter.root.position.set(1.5, 0, 3);
    this.shooter.root.rotation.y = Math.PI + 0.45;
    this.shooter.pose(stand);
    this.aims.visible = false;
    const shown = past.slice(-this.marks.length);
    this.marks.forEach((mark, i) => {
      mark.visible = i < shown.length;
      if (mark.visible) mark.position.set(shown[i].shot.x, shown[i].shot.y, far);
    });
    this.view();
    this.stage.redraw(true);
    void this.bounce();
  }

  private async bounce() {
    const mine = ++this.idle;
    if (calm()) return;
    while (mine === this.idle) {
      await this.stage.animate(900, (t) => {
        if (mine === this.idle) this.keeper.pose(ready(Math.sin(t * Math.PI * 2)));
      }, true, true);
      await new Promise((done) => setTimeout(done, 1500));
    }
  }

  private setBall(x: number, y: number, z: number) {
    this.ball.position.set(x, y, z);
    this.blob.position.set(x, 0.012, z);
    (this.blob.material as MeshBasicMaterial).opacity = Math.max(0.1, 0.8 - y * 0.45);
  }

  point(ray: Raycaster): Spot | undefined {
    const { origin, direction } = ray.ray;
    const reach = (far - origin.z) / direction.z;
    if (reach <= 0) return;
    return { x: origin.x + direction.x * reach, y: origin.y + direction.y * reach };
  }

  ground(ray: Raycaster): { x: number; z: number } | undefined {
    const { origin, direction } = ray.ray;
    if (direction.y > -0.005) return;
    const reach = -origin.y / direction.y;
    return { x: origin.x + direction.x * reach, z: origin.z + direction.z * reach };
  }

  aim(spot?: Spot) {
    this.aims.visible = Boolean(spot);
    if (spot) {
      this.aims.position.set(spot.x, spot.y, far);
      this.aims.scale.setScalar(this.side === "keeper" ? 1.5 : 1);
    }
    this.stage.redraw();
  }

  async runUp(live: () => boolean) {
    const figure = this.shooter;
    if (!figure.root.visible) return;
    const from = figure.root.position.clone();
    const to = new Vector3(0.16, 0, 0.42);
    let feet = 0;
    await this.stage.animate(calm() ? 1 : 950, (t) => {
      if (!live()) return;
      const way = easeInOut(t) * 0.35 + t * 0.65;
      figure.root.position.lerpVectors(from, to, way);
      figure.pose(t < 0.84 ? between(stand, run(way * 15), Math.min(1, t * 6)) : between(run(0.84 * 15), swingBack, (t - 0.84) / 0.16));
      if (Math.floor(way * 4.6) > feet) {
        feet += 1;
        this.onSound("step");
      }
    });
  }

  async strike({ steps, meets, caught }: Flight, kick: Kick, live: () => boolean, met: () => void) {
    const { shot, dive, ending } = kick;
    this.idle += 1;
    this.aims.visible = false;
    for (const mark of this.marks) mark.visible = false;
    const quick = calm();
    const { keeper, shooter } = this;
    const hands = ending === "saved" ? { x: shot.x, y: Math.max(0.2, Math.min(2.35, shot.y)) } : dive;
    const [start, leap, fall] = [ready(), reach(hands.x, hands.y), landed(hands.x)];
    const crouch: Pose = { ...start, at: [hands.x * 0.08, 0.68, 0], lean: [0.45, 0, -hands.x * 0.06] };
    this.onSound("kick");
    const time = (meets / perSecond) * slowly * 1000;
    const spin = new Quaternion().setFromAxisAngle(new Vector3(-1, shot.curve * 1.6, 0).normalize(), 0.2 + shot.power * 0.16);
    let last = 0;
    const through = this.stage.animate(quick ? 1 : 420, (t) => live() && shooter.pose(t < 0.35 ? between(swingBack, swingThrough, t / 0.35) : between(swingThrough, stand, easeInOut((t - 0.35) / 0.65))));
    const long = caught ? 750 : ((steps.length - 1 - meets) / perSecond) * 1000 * 1.1;
    let hit = false;
    await this.stage.animate(quick ? 300 : time + long, (t) => {
      if (!live()) return;
      const now = t * (time + long);
      const at = now < time ? (now / time) * meets : Math.min(steps.length - 1, meets + ((now - time) / 1000 / 1.1) * perSecond);
      const i = Math.floor(at);
      const [before, after] = [steps[i], steps[Math.min(steps.length - 1, i + 1)]];
      this.setBall(...(before.map((value, k) => value + (after[k] - value) * (at - i)) as [number, number, number]));
      for (; last < i; last++) this.ball.quaternion.premultiply(spin);
      if (now < time) {
        const part = now / time;
        keeper.pose(part < 0.3 ? between(start, crouch, part / 0.3) : between(crouch, leap, easeOut((part - 0.3) / 0.7)));
      } else {
        const part = Math.min(1, (now - time) / 430);
        keeper.pose(between(leap, fall, part * part));
        if (caught) {
          const held = between(leap, fall, part * part).hands;
          this.setBall((held[0][0] + held[1][0]) / 2, (held[0][1] + held[1][1]) / 2 + 0.05, line + 0.24);
        }
        if (!hit) {
          hit = true;
          met();
          this.onSound(ending);
          this.celebrateKick(kick);
        }
      }
      if (this.side === "kicker") {
        this.zoom = easeInOut(Math.min(1, now / (time + 250)));
        this.view();
      }
    });
    await through;
  }

  private celebrateKick({ shot, ending, by }: Kick) {
    if (ending === "goal") {
      this.ripple(shot);
      if (!calm()) this.confetti.burst(new Vector3(0, 1.2, far - 1), [shirts[by], "#ffffff"], 40, 0.6);
    }
    if (ending === "goal" || ending === "saved") this.stage.shake(0.05);
    this.leap(ending === "goal" ? 1 : 0.45);
  }

  private ripple({ x, y }: Spot) {
    const shape = this.net.geometry.attributes.position as BufferAttribute;
    void this.stage.animate(calm() ? 1 : 1300, (t) => {
      const force = Math.exp(-t * 4.5) * Math.cos(t * 15) * Number(t < 1);
      for (let i = 0; i < shape.count; i++) {
        const [dx, dy] = [this.netRest[i * 3] - x, this.netRest[i * 3 + 1] + this.net.position.y - y];
        shape.setZ(i, -Math.exp(-(dx * dx + dy * dy) / 0.9) * 0.62 * force);
      }
      shape.needsUpdate = true;
    }, false);
  }

  private leap(power: number) {
    if (calm()) return;
    this.flashes.visible = true;
    void this.stage.animate(1900, (t) => {
      const fade = Math.min(1, (1 - t) * 3);
      this.fans.forEach((mesh, i) => (mesh.position.y = Math.abs(Math.sin(t * 17 + Math.floor(i / 2) * 1.3)) * 0.24 * power * fade));
      this.flashes.geometry.setDrawRange(Math.floor(t * 22) * 4, 4);
      if (t === 1) this.flashes.visible = false;
    }, false);
  }

  async react({ ending, shot, dive }: Kick, caught: boolean, live: () => boolean) {
    const scored = ending === "goal";
    const { keeper, shooter } = this;
    const from = this.shooter.root.position.clone();
    const happy = (t: number): Pose => ({ ...cheer, at: [0, 0.99 + Math.abs(Math.sin(t * 9)) * 0.14, 0], feet: cheer.feet.map(([x, y, z]) => [x, y + Math.abs(Math.sin(t * 9)) * 0.14, z]) as Pose["feet"] });
    if (calm()) return;
    const x = (ending === "saved" ? shot : dive).x;
    const [low, here] = [landed(x), Math.abs(x) < 0.75 ? 0 : x * 0.72];
    await this.stage.animate(1000, (t) => {
      if (!live()) return;
      const eased = Math.min(1, t * 2.6);
      shooter.root.position.copy(from);
      shooter.pose(between(stand, scored ? happy(t) : sorry, eased));
      if (scored) return;
      const up = moved(caught ? held : happy(t), here);
      const pose = between(low, up, easeInOut(eased));
      keeper.pose(pose);
      if (caught) this.setBall((pose.hands[0][0] + pose.hands[1][0]) / 2, (pose.hands[0][1] + pose.hands[1][1]) / 2, line + 0.16 + pose.hands[0][2] * 0.5);
    });
  }

  celebrate() {
    if (calm()) return;
    this.calmDown();
    const burst = () => {
      this.confetti.burst(new Vector3((Math.random() - 0.5) * 5, 1.6, far + 2), [...colours.map(({ hex }) => hex), "#fff3d6"], 80, 0.9);
      this.leap(1);
    };
    burst();
    this.party = setInterval(burst, 900);
    setTimeout(() => this.calmDown(), 4200);
  }

  rest() {
    this.idle += 1;
  }

  calmDown() {
    clearInterval(this.party);
    this.party = undefined;
  }
}
