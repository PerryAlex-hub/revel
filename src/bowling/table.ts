import {
  BackSide,
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  type Raycaster,
  SphereGeometry,
  Vector2,
  Vector3,
} from "three";
import { colours } from "../palette.ts";
import type { Cloth, Finish } from "../profile.ts";
import { Confetti } from "../stage/confetti.ts";
import { random } from "../stage/random.ts";
import { calm, easeInOut, easeOut, type Stage } from "../stage/stage.ts";
import { canvas, clothTexture, grain, shadowTexture, texture } from "../stage/textures.ts";
import { ballSize, end, half, head, middle, perSecond, pit, type Run, spots } from "./lane.ts";
import { rack } from "./rules.ts";

const pitch = 7.4;
const near = 14;
const screenAt = head + 3;
const profile = [[0, 0], [0.1, 0], [0.115, 0.03], [0.144, 0.08], [0.198, 0.23], [0.229, 0.343], [0.242, 0.457], [0.229, 0.597], [0.188, 0.737], [0.125, 0.876], [0.1, 0.953], [0.0915, 1.016], [0.095, 1.105], [0.106, 1.194], [0.122, 1.283], [0.129, 1.372], [0.122, 1.43], [0.1, 1.48], [0.06, 1.512], [0, 1.524]];
const sideways = new Vector3(1, 0, 0);

const boards = (long: number, marks: boolean) =>
  texture(canvas(1024, (context, n) => {
    grain(context, n, "#d9a866", "#8f5a24", "#f6d9a4", 500, 21);
    const next = random(8);
    const wide = n / 20;
    for (let i = 0; i < 20; i++) {
      context.fillStyle = next() > 0.5 ? `rgb(96 48 12 / ${next() * 0.2})` : `rgb(255 232 190 / ${next() * 0.2})`;
      context.fillRect(0, i * wide, n, wide);
      context.fillStyle = "rgb(60 28 8 / 0.5)";
      context.fillRect(0, i * wide, n, 1.5);
    }
    if (!marks) return;
    context.fillStyle = "#5b2410";
    for (let i = -3; i <= 3; i++) {
      const [x, across] = [n * ((12 - Math.abs(i) * 1.1) / long), n / 2 + (i * n) / 8];
      context.beginPath();
      context.moveTo(x + n * (1.5 / long), across);
      context.lineTo(x, across - n * 0.022);
      context.lineTo(x + n * (0.3 / long), across);
      context.lineTo(x, across + n * 0.022);
      context.fill();
    }
    for (const i of [-4, -3, -2, 2, 3, 4]) {
      context.beginPath();
      context.ellipse(n * (6 / long), n / 2 + (i * n) / 10, n * (0.09 / long), n * 0.016, 0, 0, 7);
      context.fill();
    }
  }));

const pinSkin = () =>
  texture(canvas(256, (context, n) => {
    context.fillStyle = "#fbf7ee";
    context.fillRect(0, 0, n, n);
    context.fillStyle = "#c8321e";
    for (const high of [0.545, 0.61]) context.fillRect(0, n * (1 - high), n, n * 0.034);
    context.fillStyle = "#d8d0c0";
    context.fillRect(0, n * 0.97, n, n * 0.03);
  }));

const ballSkin = () =>
  texture(canvas(1024, (context, n) => {
    const next = random(44);
    context.fillStyle = "#b4b4b4";
    context.fillRect(0, 0, n, n);
    context.filter = "blur(7px)";
    for (let i = 0; i < 130; i++) {
      const shade = 60 + next() * 195;
      context.strokeStyle = `rgb(${shade} ${shade} ${shade} / 0.5)`;
      context.lineWidth = 6 + next() * 34;
      let [x, at, angle] = [next() * n, next() * n, next() * 7];
      context.beginPath();
      context.moveTo(x, at);
      for (let j = 0; j < 9; j++) {
        angle += (next() - 0.5) * 1.5;
        [x, at] = [x + Math.cos(angle) * 60, at + Math.sin(angle) * 60];
        context.lineTo(x, at);
      }
      context.stroke();
    }
    context.filter = "none";
    context.fillStyle = "#08080c";
    for (const [dx, dy] of [[-17, -14], [17, -14], [0, 30]]) {
      context.beginPath();
      context.ellipse(n * 0.25 + dx, n * 0.42 + dy, 9, 15, 0, 0, 7);
      context.fill();
    }
  }));

const arrow = () =>
  texture(canvas(256, (context, n) => {
    for (let i = 0; i < 4; i++) {
      context.fillStyle = `rgb(255 214 110 / ${0.95 - i * 0.22})`;
      const top = n * (0.78 - i * 0.24);
      context.beginPath();
      context.moveTo(n / 2, top);
      context.lineTo(n * 0.9, top + n * 0.17);
      context.lineTo(n * 0.9, top + n * 0.1);
      context.lineTo(n / 2, top - n * 0.07);
      context.lineTo(n * 0.1, top + n * 0.1);
      context.lineTo(n * 0.1, top + n * 0.17);
      context.fill();
    }
  }));

export class Table {
  onKnock: (strength: number) => void = () => {};
  private readonly stage: Stage;
  private readonly confetti: Confetti;
  private readonly pins: InstancedMesh;
  private readonly ball: Group;
  private readonly twins: Mesh[] = [];
  private readonly ballPaint = new MeshStandardMaterial({ map: ballSkin(), roughness: 0.08, envMapIntensity: 1.5 });
  private readonly blob: Mesh;
  private readonly aim: Mesh;
  private readonly bar: Mesh;
  private readonly cloth = new MeshStandardMaterial({ roughness: 0.9 });
  private readonly sign = new MeshStandardMaterial({ roughness: 0.6, emissiveIntensity: 0.5, emissive: "#ffffff" });
  private readonly glow = new MeshBasicMaterial({ toneMapped: false });
  private portrait = false;
  private look = 0;
  private party?: ReturnType<typeof setInterval>;

  constructor(stage: Stage) {
    this.stage = stage;
    this.confetti = new Confetti(stage);
    stage.camera.near = 0.5;
    const { scene, lamp } = stage;
    lamp.color.set("#fff0dc");
    lamp.intensity = 2.4;
    lamp.position.set(-5, 17, head + 15);
    lamp.target.position.set(0, 0, head - 1);
    Object.assign(lamp.shadow.camera, { left: -6, right: 6, top: 7, bottom: -7, near: 4, far: 36 });
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.camera.updateProjectionMatrix();
    const deckLight = new PointLight("#fff3e0", 26, 11, 1.4);
    deckLight.position.set(0, 2.7, head + 0.8);
    const nearLight = new PointLight("#ffdcae", 40, 30, 1.5);
    nearLight.position.set(2, 9, 7);
    scene.add(lamp.target, deckLight, nearLight);

    const standing = (mesh: Mesh) => {
      const twin = mesh.clone();
      twin.scale.y *= -1;
      twin.position.y *= -1;
      twin.castShadow = false;
      this.twins.push(twin);
      scene.add(mesh, twin);
      return mesh;
    };
    const flat = (wide: number, long: number, x: number, high: number, z: number, material: Mesh["material"]) => {
      const mesh = new Mesh(new PlaneGeometry(long, wide), material);
      mesh.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      mesh.position.set(x, high, z);
      mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    };
    const lane = new MeshStandardMaterial({ map: boards(-end, true), roughness: 0.16, envMapIntensity: 0.55, transparent: true, opacity: 0.8 });
    const floorboards = new MeshStandardMaterial({ map: boards(near, false), roughness: 0.3, envMapIntensity: 0.6 });
    floorboards.map!.repeat.set(1, 12);
    const black = new MeshStandardMaterial({ color: "#0a0c16", roughness: 0.75 });
    const steel = new MeshStandardMaterial({ color: "#39405c", roughness: 0.34, metalness: 0.5, side: BackSide });
    for (const x of [-pitch, 0, pitch]) {
      flat(half * 2, -end, x, 0, end / 2, lane);
      for (const side of [-1, 1]) {
        const gutter = new Mesh(new CylinderGeometry(0.5, 0.5, -end, 16, 1, true, Math.PI / 2, Math.PI), steel);
        gutter.rotation.set(-Math.PI / 2, 0, 0);
        gutter.position.set(x + side * (half + 0.5), 0.01, end / 2);
        scene.add(gutter);
      }
      for (const side of [-1, 1]) {
        const wall = new Mesh(new BoxGeometry(0.2, 4.4, 9), black);
        wall.position.set(x + side * (half + 1.12), 1.2, head - 2.9);
        scene.add(wall);
      }
    }
    flat(pitch * 3 + 30, near, 0, 0.004, near / 2, floorboards);
    flat(half * 2 + 60, 0.12, 0, 0.012, 0, black);
    for (const x of [-pitch * 1.5, -pitch / 2, pitch / 2, pitch * 1.5]) {
      const strip = new Mesh(new BoxGeometry(pitch - half * 2 - 2, 0.16, -end), this.cloth);
      strip.position.set(x, 0, end / 2);
      scene.add(strip);
      for (const side of [-1, 1]) {
        const line = new Mesh(new BoxGeometry(0.05, 0.05, -screenAt), this.glow);
        line.position.set(x + side * (pitch / 2 - half - 1.06), 0.1, screenAt / 2);
        scene.add(line);
      }
    }
    for (const side of [-1, 1]) {
      const far = new Mesh(new PlaneGeometry(26, 60), this.cloth);
      far.rotation.x = -Math.PI / 2;
      far.position.set(side * (pitch * 1.5 + 13.6), 0.02, -26);
      scene.add(far);
    }
    flat(70, 8, 0, pit, end - 3, black);
    const curtain = new Mesh(new PlaneGeometry(70, 7), new MeshStandardMaterial({ color: "#12162a", roughness: 0.95 }));
    curtain.position.set(0, 1.6, end - 3.4);
    scene.add(curtain);
    const sign = new Mesh(new PlaneGeometry(pitch * 3, 4.4), this.sign);
    sign.position.set(0, 5.1, screenAt);
    standing(sign);
    const edge = new Mesh(new BoxGeometry(pitch * 3, 0.09, 0.12), this.glow);
    edge.position.set(0, 2.88, screenAt + 0.05);
    standing(edge);
    const above = new Mesh(new PlaneGeometry(70, 12), black);
    above.position.set(0, 13.2, screenAt);
    scene.add(above);
    const lampPaint = new MeshBasicMaterial({ color: new Color("#ffe7c2").multiplyScalar(1.5), toneMapped: false });
    for (const z of [-7, -16, -25]) {
      const strip = new Mesh(new BoxGeometry(3.4, 0.12, 0.34), lampPaint);
      strip.position.set(0, 9.5, z);
      standing(strip);
    }

    const shape = new LatheGeometry(profile.map(([radius, high]) => new Vector2(radius, high - middle)), 28);
    const { uv, position } = shape.attributes;
    for (let i = 0; i < uv.count; i++) uv.setY(i, (position.getY(i) + middle) / 1.524);
    const paint = new MeshStandardMaterial({ map: pinSkin(), roughness: 0.17, envMapIntensity: 1.1 });
    const upright = new Quaternion();
    this.pins = new InstancedMesh(shape, paint, rack.length);
    this.pins.castShadow = this.pins.receiveShadow = true;
    this.pins.frustumCulled = false;
    const mirror = new InstancedMesh(shape, paint, rack.length);
    mirror.instanceMatrix = this.pins.instanceMatrix;
    mirror.scale.y = -1;
    mirror.frustumCulled = false;
    const others = new InstancedMesh(shape, paint, rack.length * 2);
    rack.forEach((pin) => [-pitch, pitch].forEach((x, i) => others.setMatrixAt(pin + i * 10, new Matrix4().compose(new Vector3(spots[pin][0] + x, middle, spots[pin][1]), upright, new Vector3(1, 1, 1)))));
    const othersMirror = new InstancedMesh(shape, paint, rack.length * 2);
    othersMirror.instanceMatrix = others.instanceMatrix;
    othersMirror.scale.y = -1;
    for (const mesh of [others, othersMirror]) mesh.frustumCulled = false;
    scene.add(this.pins, mirror, others, othersMirror);

    const sphere = new Mesh(new SphereGeometry(ballSize, 48, 32), this.ballPaint);
    sphere.castShadow = true;
    this.ball = new Group();
    this.ball.add(sphere);
    const twin = new Mesh(sphere.geometry, this.ballPaint);
    this.twins.push(twin);
    scene.add(this.ball, twin);
    this.ballTwin = twin;
    const cast = new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
    this.blob = flat(1.5, 1.5, 0, 0.014, 0, cast);
    this.aim = flat(0.8, 3.4, 0, 0.016, -2.6, new MeshBasicMaterial({ map: arrow(), transparent: true, depthWrite: false, toneMapped: false }));
    this.aim.rotation.set(-Math.PI / 2, 0, 0);
    this.aim.geometry = new PlaneGeometry(0.8, 3.4);
    for (const mesh of [this.blob, this.aim]) mesh.renderOrder = 2;
    this.bar = new Mesh(new BoxGeometry(half * 2 + 1.7, 0.9, 0.18), this.cloth);
    this.bar.castShadow = true;
    this.bar.visible = false;
    scene.add(this.bar);
    stage.onLayout = (portrait) => {
      this.portrait = portrait;
      this.view(this.look);
    };
    this.stand(rack);
    this.place(0);
  }
  private readonly ballTwin: Mesh;

  dress(cloth: Cloth, finish: Finish) {
    this.cloth.map?.dispose();
    this.cloth.map = clothTexture(cloth.ground, cloth.line);
    this.cloth.map.repeat.set(2, 2);
    this.sign.map?.dispose();
    this.sign.map = this.sign.emissiveMap = texture(canvas(1024, (context, n) => {
      context.fillStyle = cloth.ground;
      context.fillRect(0, 0, n, n);
      context.strokeStyle = cloth.line;
      context.globalAlpha = 0.5;
      for (const x of [0, n / 3, (n * 2) / 3, n]) {
        for (let ring = 1; ring < 9; ring++) {
          context.lineWidth = ring % 2 ? 7 : 2.5;
          context.beginPath();
          context.ellipse(x, n, ring * 17, ring * 84, 0, 0, 7);
          context.stroke();
        }
      }
      context.globalAlpha = 1;
      context.fillStyle = "#f7ecd8";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.scale(1, 5);
      context.font = '900 66px "Gabarito Variable", system-ui, sans-serif';
      for (const x of [n / 6, n / 2, (n * 5) / 6]) context.fillText("Revel", x, n / 10);
    }));
    this.cloth.needsUpdate = this.sign.needsUpdate = true;
    this.glow.color.set("#f2b233").multiplyScalar(1.25);
    Object.assign(this.ballPaint, { roughness: Math.max(0.05, finish.roughness * 0.35), metalness: finish.metalness * 0.7 });
    this.stage.mood("#070a1a");
    this.stage.redraw(true);
  }

  private view(look: number, x = 0) {
    this.look = look;
    const rest = this.portrait ? { at: [0, 4.5, 10.6], to: [0, -0.2, -15], fov: 47 } : { at: [0, 3.9, 10.4], to: [0, 0.3, -15], fov: 33 };
    const close = this.portrait ? { at: [0, 4.1, head + 14], to: [0, 0.5, head - 1.6], fov: 47 } : { at: [0, 3.3, head + 11.5], to: [0, 0.7, head - 1.6], fov: 33 };
    const mix = (a: number[], b: number[]) => new Vector3(...a.map((from, i) => from + (b[i] - from) * look));
    const at = mix(rest.at, close.at);
    at.x = x * 0.35;
    this.stage.eye = { at, to: mix(rest.to, close.to), fov: rest.fov };
    const fog = this.stage.scene.fog as unknown as { near: number; far: number };
    [fog.near, fog.far] = [44, 96];
    this.stage.frame();
  }

  rest() {
    this.view(0);
  }

  private setBall(x: number, high: number, z: number, turn: Quaternion) {
    this.ball.position.set(x, high, z);
    this.ball.quaternion.copy(turn);
    this.ballTwin.position.set(x, -high, z);
    this.ballTwin.quaternion.copy(turn);
    this.ballTwin.visible = Math.abs(x) < half;
    this.blob.visible = this.ballTwin.visible && z > end;
    this.blob.position.set(x, 0.014, z);
  }

  colour(player: number) {
    this.ballPaint.color.set(colours[[3, 0, 1, 2][player]].hex).multiplyScalar(1.7);
  }

  place(x: number, aiming = false) {
    this.setBall(x, ballSize, 0, new Quaternion().setFromAxisAngle(sideways, 0.9));
    this.ball.visible = true;
    this.aim.visible = aiming;
    this.aim.position.x = x;
    this.stage.redraw();
  }

  private setPin(pin: number, at: Vector3, turn: Quaternion, size = 1) {
    this.pins.setMatrixAt(pin, new Matrix4().compose(at, turn, new Vector3(size, size, size)));
    this.pins.instanceMatrix.needsUpdate = true;
  }

  stand(standing: number[], high = 0) {
    for (const pin of rack) this.setPin(pin, new Vector3(spots[pin][0], middle + high, spots[pin][1]), new Quaternion(), standing.includes(pin) ? 1 : 0);
    this.stage.redraw(true);
  }

  touches(ray: Raycaster, high = ballSize): Vector3 | undefined {
    const { origin, direction } = ray.ray;
    if (direction.y > -0.01) return;
    const reach = (high - origin.y) / direction.y;
    return origin.clone().addScaledVector(direction, reach);
  }

  async roll(run: Run, standing: number[], live: () => boolean, met: () => void) {
    const { steps, meets, knocks, gutter } = run;
    this.aim.visible = false;
    let heard = 0;
    let hit = false;
    let x = 0;
    const [from, to, mixed, last] = [new Quaternion(), new Quaternion(), new Quaternion(), new Quaternion()];
    const still = calm();
    await this.stage.animate((steps.length / perSecond) * 1000, (t) => {
      if (!live()) return;
      const at = t * (steps.length - 1);
      const [i, j] = [Math.floor(at), Math.ceil(at)];
      const [before, after, part] = [steps[i], steps[j], at - i];
      const between = (k: number) => before[k] + (after[k] - before[k]) * part;
      const [bx, by, bz] = [between(0), between(1), between(2)];
      if (at < meets) last.setFromAxisAngle(sideways, bz / ballSize + 0.9);
      const turn = at < meets ? last : mixed.fromArray(before, 3).slerp(to.fromArray(after, 3), part).multiply(last);
      this.setBall(bx, by, bz, turn);
      this.ball.visible = bz > end - 2.6;
      standing.forEach((pin, n) => {
        const k = (n + 1) * 7;
        from.fromArray(before, k + 3).slerp(to.fromArray(after, k + 3), part);
        this.setPin(pin, new Vector3(between(k), between(k + 1), between(k + 2)), from);
      });
      x += (bx - x) * 0.1;
      this.view(still ? 1 : easeOut(Math.min(1, Math.max(0, -bz / -end))) * 0.25 + Math.min(1, Math.max(0, -bz / -head)) * 0.75, still ? 0 : x);
      if (!hit && at >= (gutter ?? meets + 1)) {
        hit = true;
        met();
      }
      while (heard < knocks.length && knocks[heard].step <= at) this.onKnock(knocks[heard++].strength);
    });
  }

  async tidy(standing: number[], next: number[], player: number) {
    const fresh = next.length === rack.length;
    const time = calm() ? 1 : 420;
    this.bar.visible = true;
    const up = new Quaternion();
    const lift = (high: number) => standing.forEach((pin) => this.setPin(pin, new Vector3(spots[pin][0], middle + high, spots[pin][1]), up));
    await this.stage.animate(time, (t) => {
      this.bar.position.set(0, 3.4 - easeInOut(t) * 2.9, head + 1.6);
      if (!fresh) lift(easeInOut(t) * 4);
    });
    const places = rack.map((pin) => {
      const [matrix, at, turn, size] = [new Matrix4(), new Vector3(), new Quaternion(), new Vector3()];
      this.pins.getMatrixAt(pin, matrix);
      matrix.decompose(at, turn, size);
      return { pin, at, turn, size: size.x };
    });
    await this.stage.animate(time * 1.4, (t) => {
      const z = head + 1.6 - easeInOut(t) * 6.4;
      this.bar.position.z = z;
      for (const { pin, at, turn, size } of places) {
        if (size === 0 || (!fresh && standing.includes(pin)) || at.z < z - 0.4) continue;
        const pushed = z - 0.4;
        this.setPin(pin, new Vector3(at.x, pushed < end ? Math.max(pit - 1, at.y - (end - pushed) * 1.6) : at.y, pushed), turn);
      }
    });
    for (const { pin } of places) if (fresh || !standing.includes(pin)) this.setPin(pin, new Vector3(), up, 0);
    this.ball.visible = false;
    const look = this.look;
    await this.stage.animate(time * 2, (t) => {
      const eased = easeInOut(t);
      this.bar.position.set(0, 0.5 + Math.min(1, t * 2) * 2.9, head + 1.6);
      for (const pin of next) this.setPin(pin, new Vector3(spots[pin][0], middle + (1 - easeOut(t)) * 4, spots[pin][1]), up);
      this.view(look * (1 - eased));
    });
    this.bar.visible = false;
    this.colour(player);
    this.place(0);
  }

  burst() {
    if (!calm()) this.confetti.burst(new Vector3(0, 1.4, head + 1), [...colours.map(({ hex }) => hex), "#fff3d6"], 90, 1.1);
  }

  celebrate() {
    if (calm()) return;
    this.calmDown();
    this.burst();
    this.party = setInterval(() => this.burst(), 800);
    setTimeout(() => this.calmDown(), 4200);
  }

  calmDown() {
    clearInterval(this.party);
    this.party = undefined;
  }
}

