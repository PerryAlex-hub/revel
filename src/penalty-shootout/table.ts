import { AdditiveBlending, CatmullRomCurve3, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, type Raycaster, RingGeometry, SphereGeometry, TubeGeometry, Vector3 } from "three";
import { colours } from "../palette.ts";
import type { Cloth, Finish } from "../profile.ts";
import { Confetti } from "../stage/confetti.ts";
import { calm, easeInOut, easeOut, type Stage } from "../stage/stage.ts";
import { shadowTexture } from "../stage/textures.ts";
import kicking from "./assets/kick.json" with { type: "json" };
import { footballSkin, ringSkin } from "./ball.ts";
import { ballSize, type Dive, far, fly, type Flight, perSecond, reached, type Shot, type Spot, spreadOf, timeOf, walks } from "./flight.ts";
import { Player, type Strip } from "./player.ts";
import { beaten, cheer, held, landed, reach, ready, shuffle, sorry, spring } from "./poses.ts";
import { between, moved, type Pose, readMoves } from "./rig.ts";
import type { Kick } from "./rules.ts";
import { type Ground, loadGround, Stadium } from "./stadium.ts";

export type Side = "kicker" | "keeper";
export type Sound = "kick" | "goal" | "caught" | "parried" | "post" | "wide" | "step" | "bounce" | "land";
export type Cast = { players: Player[]; ground: Ground };
type Attack = { shot: Shot; part: number; kick?: Kick; dive?: Dive; over: Promise<void> };

const line = far + 0.2;
const starts = 16;
const quicker = 1.12;
const pace = 3.4;
const strips: { field: Strip; goal: Strip }[] = [
  { field: { shirt: colours[3].hex, shorts: "#f2f2ee", socks: colours[3].hex, trim: "#fff4dc", boots: "#ff7a1a", number: 9 }, goal: { shirt: "#f0b21f", shorts: "#15181f", socks: "#f0b21f", trim: "#15181f", boots: "#20c5e8", number: 1 } },
  { field: { shirt: colours[0].hex, shorts: colours[0].hex, socks: "#f4f4f0", trim: "#ffffff", boots: "#e8ff3a", number: 10 }, goal: { shirt: "#e85a9b", shorts: "#2a1324", socks: "#e85a9b", trim: "#2a1324", boots: "#f4f4f0", number: 1 } },
];

export async function gather(): Promise<Cast> {
  const [ade, tobi, ground] = await Promise.all([Player.load("ade"), Player.load("tobi"), loadGround()]);
  return { players: [ade, tobi], ground };
}

export class Table {
  onSound: (sound: Sound, strength: number) => void = () => {};
  private readonly stage: Stage;
  private readonly players: Player[];
  private readonly stadium: Stadium;
  private readonly confetti: Confetti;
  private readonly moves = readMoves(kicking);
  private readonly ball: Mesh;
  private readonly ballPaint = new MeshStandardMaterial({ map: footballSkin(), roughness: 0.3, envMapIntensity: 1.2 });
  private readonly blob: Mesh;
  private readonly aims = new Group();
  private readonly ring: Mesh;
  private readonly spread: Mesh;
  private readonly path: Mesh;
  private readonly marks: Mesh[] = [];
  private attacking?: Attack;
  private cloth!: Cloth;
  private side: Side = "kicker";
  private portrait = true;
  private kicker = 0;
  private turn = 0;
  private party?: ReturnType<typeof setInterval>;
  private zoom = 0;
  private after = 0;
  private goTo = 0;
  private walking = 0;
  private stride = 0;

  constructor(stage: Stage, { players, ground }: Cast) {
    this.stage = stage;
    this.players = players;
    this.confetti = new Confetti(stage);
    const { scene, lamp, camera } = stage;
    camera.near = 0.3;
    camera.far = 140;
    scene.environmentIntensity = 0.62;
    lamp.color.set("#f6f6ff");
    lamp.intensity = 3.6;
    lamp.position.set(-13, 21, 9);
    lamp.target.position.set(0, 0, -6);
    Object.assign(lamp.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 5, far: 46 });
    lamp.shadow.normalBias = 0.015;
    lamp.shadow.camera.updateProjectionMatrix();
    scene.add(lamp.target);
    this.stadium = new Stadium(stage, ground);
    for (const player of players) scene.add(player.root);

    this.ball = new Mesh(new SphereGeometry(ballSize, 40, 28), this.ballPaint);
    this.ball.castShadow = true;
    this.blob = new Mesh(new PlaneGeometry(0.42, 0.42), new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.renderOrder = 2;
    scene.add(this.ball, this.blob);

    const bright = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: DoubleSide } as const;
    this.ring = new Mesh(new PlaneGeometry(0.42, 0.42), new MeshBasicMaterial({ map: ringSkin("#ffffff"), ...bright }));
    this.spread = new Mesh(new RingGeometry(0.94, 1, 56), new MeshBasicMaterial({ color: "#ffd35c", ...bright }));
    this.path = new Mesh(new SphereGeometry(0.01), new MeshBasicMaterial({ color: "#ffd35c", opacity: 0.6, blending: AdditiveBlending, ...bright }));
    for (const mesh of [this.ring, this.spread, this.path]) mesh.renderOrder = 5;
    this.path.frustumCulled = false;
    this.aims.add(this.ring, this.spread);
    this.aims.visible = this.path.visible = false;
    scene.add(this.aims, this.path);
    const old = new MeshBasicMaterial({ map: ringSkin("#ffffff"), opacity: 0.5, ...bright });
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

  dress(cloth: Cloth, finish: Finish) {
    this.cloth = cloth;
    this.stadium.dress(cloth);
    Object.assign(this.ballPaint, { roughness: Math.max(0.2, finish.roughness), metalness: finish.metalness * 0.5 });
    this.change(this.kicker);
    this.stage.mood(cloth.night);
    this.stage.redraw(true);
  }

  private change(kicker: number) {
    this.kicker = kicker;
    if (this.cloth) this.players.forEach((player, i) => player.wear(i === kicker ? strips[i].field : strips[i].goal, this.cloth, i !== kicker));
  }

  private get keeper() {
    return this.players[1 - this.kicker];
  }

  private get shooter() {
    return this.players[this.kicker];
  }

  private view() {
    const { zoom, after, portrait, stage } = this;
    const { insets, camera } = stage;
    const kicking = this.side === "kicker";
    const at = kicking
      ? new Vector3(0, portrait ? 2.6 : 3, (portrait ? 5.6 : 7) - zoom * 0.8 + after * 0.6)
      : new Vector3(0, portrait ? 4.4 : 3.5, far - (portrait ? 12 : 9.5));
    const away = Math.abs(at.z - far);
    const open = 1 - (insets.left + insets.right) / Math.max(1, stage.renderer.domElement.clientWidth);
    const needs = Math.max(4.1 / (away * camera.aspect * open), (kicking ? 4.9 : 3.5) / away);
    this.stage.eye = { at, to: new Vector3(0, kicking ? 0.9 : portrait ? 3.3 : 1.7, far), fov: (Math.atan(needs) * 360) / Math.PI };
    this.stadium.look(kicking);
    const fog = stage.scene.fog as unknown as { near: number; far: number };
    [fog.near, fog.far] = [34, 110];
    stage.frame();
  }

  private stand(bob = 0, sway = 0) {
    if (this.attacking?.dive) return;
    this.keeper.pose(this.walking ? shuffle(this.stride, this.walking) : ready(bob, sway));
  }

  get stood() {
    return this.keeper.root.position.x;
  }

  walk(x: number) {
    if (this.side !== "keeper" || this.attacking?.dive) return;
    this.goTo = Math.max(-walks, Math.min(walks, x));
    if (this.walking || Math.abs(this.goTo - this.stood) < 0.03) return;
    this.walking = Math.sign(this.goTo - this.stood);
    void this.stage.every((_, gap) => {
      const left = this.goTo - this.stood;
      if (this.attacking?.dive || this.side !== "keeper" || Math.abs(left) < 0.02) {
        this.walking = 0;
        this.stand();
        return false;
      }
      this.walking = Math.sign(left);
      const moved = Math.sign(left) * Math.min(Math.abs(left), (pace * gap) / 1000);
      this.keeper.root.position.x += moved;
      this.stride += Math.abs(moved) * 7;
      this.stand();
      return true;
    });
  }

  set(side: Side, kicker: number, past: Kick[] = []) {
    this.attacking = undefined;
    if (this.side !== side || kicker !== this.kicker) this.goTo = 0;
    this.side = side;
    [this.zoom, this.after] = [0, 0];
    this.change(kicker);
    this.setBall(0, ballSize, 0);
    this.ball.quaternion.set(0.2, 0.3, 0.1, 0.9).normalize();
    this.keeper.root.position.set(this.goTo, 0, line);
    this.keeper.root.rotation.y = 0;
    this.stand();
    this.shooter.root.position.set(0, 0, 0);
    this.shooter.root.rotation.y = Math.PI;
    this.shooter.pose(this.moves[starts]);
    this.aim();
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
    const mine = ++this.turn;
    if (calm()) return;
    while (mine === this.turn) {
      await this.stage.animate(1500, (t) => {
        if (mine !== this.turn) return;
        const way = Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI);
        this.stand(Math.abs(Math.sin(t * Math.PI * 4)) * Math.sin(t * Math.PI), way);
        const still = this.moves[starts];
        this.shooter.pose({ ...still, at: still.at.clone().setY(still.at.y - Math.sin(t * Math.PI) * 0.008), chest: still.chest.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.sin(t * Math.PI) * 0.035)) });
      }, true, true);
      await new Promise((done) => setTimeout(done, 1100));
    }
  }

  private setBall(x: number, y: number, z: number) {
    const grown = this.side === "keeper" ? 1 + 0.7 * Math.max(0, Math.min(1, 1 - z / far)) : 1;
    this.ball.scale.setScalar(grown);
    this.ball.position.set(x, y + (grown - 1) * ballSize, z);
    this.blob.position.set(x, 0.012, z);
    (this.blob.material as MeshBasicMaterial).opacity = Math.max(0.1, 0.8 - y * 0.45);
  }

  point(ray: Raycaster): Spot | undefined {
    const { origin, direction } = ray.ray;
    const reach = (far - origin.z) / direction.z;
    if (reach <= 0) return;
    return { x: origin.x + direction.x * reach, y: origin.y + direction.y * reach };
  }

  ballOnScreen() {
    return this.stage.onScreen(this.ball.position);
  }

  aim(shot?: Shot) {
    this.aims.visible = this.path.visible = Boolean(shot);
    if (shot) {
      this.aims.position.set(shot.x, shot.y, far);
      this.spread.scale.setScalar(spreadOf(shot) + 0.06);
      const heat = new Color("#7dff9a").lerp(new Color("#ffd35c"), Math.min(1, shot.power * 1.6)).lerp(new Color("#ff5a3c"), Math.max(0, shot.power * 2.2 - 1.2));
      (this.spread.material as MeshBasicMaterial).color.copy(heat);
      (this.path.material as MeshBasicMaterial).color.copy(heat);
      const { steps, meets } = fly(shot, { x: 0, y: 1, when: 1, from: 0 }, "goal");
      const places = Array.from({ length: 15 }, (_, i) => new Vector3(...steps[Math.round((i / 14) * meets)]));
      this.path.geometry.dispose();
      this.path.geometry = new TubeGeometry(new CatmullRomCurve3(places), 28, 0.022, 5);
    }
    this.stage.redraw();
  }

  get part(): number | undefined {
    return this.attacking && this.attacking.part;
  }

  attack(shot: Shot, { slow, live, arrived }: { slow: number; live: () => boolean; arrived: () => void }) {
    const mine = ++this.turn;
    const here = () => mine === this.turn && live();
    this.aim();
    for (const mark of this.marks) mark.visible = false;
    const attack: Attack = { shot, part: 0, over: Promise.resolve() };
    this.attacking = attack;
    attack.over = this.play(attack, slow, here, arrived);
  }

  get guarding() {
    return this.side === "keeper";
  }

  get under() {
    return Boolean(this.attacking);
  }

  dive(dive: Dive) {
    if (this.attacking) this.attacking.dive ??= dive;
  }

  async settle(kick: Kick, met: (caught: boolean) => void) {
    const attack = this.attacking;
    if (!attack) return;
    attack.dive ??= kick.dive;
    attack.kick = kick;
    this.met = met;
    await attack.over;
  }
  private met: (caught: boolean) => void = () => {};

  private async play(attack: Attack, slow: number, live: () => boolean, arrived: () => void) {
    const quick = calm();
    const { keeper, shooter, moves, stage } = this;
    const { hit, rate } = kicking;
    const { shot } = attack;
    const frame = (at: number): Pose => {
      const i = Math.min(moves.length - 1, Math.max(0, Math.floor(at)));
      return at >= moves.length - 1 ? moves[moves.length - 1] : between(moves[i], moves[i + 1], at - i);
    };
    let steps = 0;
    const planted = [40, 57];
    await stage.animate(quick ? 1 : ((hit - starts) / rate / quicker) * 1000, (t) => {
      if (!live()) return;
      const at = starts + (hit - starts) * t;
      shooter.pose(frame(at));
      if (!quick && at > planted[steps]) {
        steps += 1;
        this.onSound("step", this.side === "kicker" ? 0.1 + steps * 0.12 : 0.1);
      }
      this.stand(Math.abs(Math.sin(t * 9)) * 0.8, Math.sin(t * 5) * 0.9);
      if (this.side === "kicker") {
        this.zoom = easeInOut(t) * 0.18;
        this.view();
      }
    });
    if (!live()) return;
    this.onSound("kick", 0.55 + shot.power * 0.45);

    const flight = fly(shot, { x: 0, y: 1, when: 1, from: 0 }, "goal");
    const time = timeOf(shot) * slow * 1000;
    const spin = new Quaternion().setFromAxisAngle(new Vector3(-1, shot.curve * 1.6, 0).normalize(), (0.2 + shot.power * 0.16) / slow);
    let leapt = 0;
    let told = false;
    let [pushed, stood] = [ready(0.2, 0), 0];
    const leaping = (dive: Dive, now: number): Pose => {
      if (!leapt) {
        leapt = Math.max(1, Math.min(now, dive.when * time));
        stood = this.stood;
        pushed = this.walking ? shuffle(this.stride, this.walking) : pushed;
      }
      const long = Math.max(150, time - leapt);
      const [since, push] = [now - leapt, Math.min(70, long * 0.24)];
      const part = Math.min(1, Math.max(0, since - push) / (long - push));
      const quickly = 1 - (1 - part) ** Math.max(2, long / 190);
      keeper.root.position.x = stood + (dive.from - stood) * Math.min(1, quickly * 1.5);
      const hands = this.handsFor(dive, attack);
      const spot = { x: hands.x - dive.from, y: hands.y };
      const crouch = spring(Math.max(-1, Math.min(1, spot.x)));
      return since < push ? between(pushed, crouch, easeOut(since / push)) : between(crouch, reach(spot), quickly);
    };
    let [clock, kicked] = [0, 0];
    await stage.every((ms, gap) => {
      if (!live()) return false;
      kicked = ms;
      const waits = !attack.kick && clock > time * 0.8;
      clock = Math.min(attack.kick ? time : time * 0.97, clock + gap * (waits ? 0.35 : 1));
      attack.part = clock / time;
      if (attack.part > 0.93 && !attack.kick && !told) {
        told = true;
        arrived();
      }
      const at = attack.part * flight.meets;
      const i = Math.min(flight.meets - 1, Math.floor(at));
      this.setBall(...(flight.steps[i].map((value, k) => value + (flight.steps[i + 1][k] - value) * (at - i)) as [number, number, number]));
      this.ball.quaternion.premultiply(spin);
      if (!quick) shooter.pose(frame(hit + (ms / 1000) * rate));
      const { dive } = attack;
      if (!dive) this.stand(0.2);
      else if (clock >= dive.when * time * 0.98) keeper.pose(leaping(dive, clock));
      if (this.side === "kicker") {
        this.zoom = 0.18 + easeInOut(attack.part) * 0.62;
        this.view();
      }
      return clock < time;
    });
    if (!live() || !attack.kick) return;
    await this.finish(attack.kick, kicked, frame, live);
  }

  private handsFor(dive: Dive, { shot, kick }: Attack): Spot {
    const got = reached(dive, shot);
    return kick?.ending === "saved" ? { x: shot.x, y: Math.max(0.2, Math.min(2.4, shot.y)) } : { x: got.x, y: Math.max(0.25, got.y) };
  }

  private async finish(kick: Kick, kicked: number, frame: (at: number) => Pose, live: () => boolean) {
    const { keeper, shooter, stage } = this;
    const { shot, dive, ending, by } = kick;
    const attack = { shot, part: 1, kick, over: Promise.resolve() };
    const { steps, meets, caught }: Flight = fly(shot, dive, ending);
    const wrists = this.handsFor(dive, attack);
    const hands = { x: wrists.x - dive.from, y: wrists.y };
    keeper.root.position.x = dive.from;
    const [leap, fall] = [reach(hands), landed(hands)];
    const wide = Math.abs(hands.x) > 0.7;
    this.met(caught);
    this.onSound(ending === "saved" ? (caught ? "caught" : "parried") : ending, 0.6 + shot.power * 0.4);
    if (ending === "goal") {
      this.stadium.ripple(shot);
      if (!calm()) this.confetti.burst(new Vector3(0, 1.2, far - 1), [strips[by].field.shirt, "#ffffff"], 40, 0.6);
    }
    if (ending === "goal" || ending === "saved") stage.shake(0.05);
    this.stadium.leap(ending === "goal" ? 1 : 0.4);

    const scored = ending === "goal";
    const last = frame(1e9);
    const spot = { x: last.at.x, z: last.at.z };
    const from = wide ? hands.x * 0.72 : hands.x * 0.6;
    const long = calm() ? 400 : 2500;
    let [down, hops, tumble] = [false, 0, 1];
    let low = steps[meets][1];
    await stage.every((ms) => {
      if (!live()) return false;
      const at = Math.min(steps.length - 1.001, meets + (ms / 1000) * perSecond);
      const i = Math.floor(at);
      const place = steps[i].map((value, k) => value + (steps[i + 1][k] - value) * (at - i)) as [number, number, number];
      const landing = Math.min(1, ms / 430);
      let pose = between(leap, fall, landing * landing);
      if (landing === 1 && !down) {
        down = true;
        if (wide) this.onSound("land", 0.7);
      }
      const up = easeInOut(Math.min(1, Math.max(0, (ms - 780) / 620)));
      const calmly = Math.max(0, (ms - 1100) / 1000);
      if (up > 0) pose = between(pose, moved(caught ? held() : scored ? beaten() : ending === "saved" ? cheer(calmly) : held(), from), up);
      keeper.pose(pose);
      if (caught) {
        const [a, b] = keeper.grips;
        const grip = a.clone().add(b).multiplyScalar(0.5).add(keeper.root.position);
        const pull = Math.min(1, ms / 90);
        this.setBall(...(place.map((value, k) => value + (grip.getComponent(k) + (k === 2 ? 0.07 : 0) - value) * pull) as [number, number, number]));
      } else {
        if (place[1] <= ballSize + 0.005 && low > ballSize + 0.03 && hops < 3) this.onSound("bounce", 0.5 / ++hops);
        low = place[1];
        tumble *= 0.985;
        this.ball.quaternion.premultiply(new Quaternion().setFromAxisAngle(new Vector3(-0.8, 0.3, 0.5).normalize(), 0.16 * tumble));
        this.setBall(...place);
      }
      const since = (kicked + ms) / 1000;
      const after = easeInOut(Math.min(1, Math.max(0, (since - 1.05) / 0.4)));
      const mood = Math.max(0, since - 1.05);
      shooter.pose(after > 0 ? between(frame(kicking.hit + since * kicking.rate), moved(scored ? cheer(mood) : sorry(mood), spot.x, 0, spot.z), after) : frame(kicking.hit + since * kicking.rate));
      if (this.side === "kicker") {
        this.zoom = Math.min(1, 0.8 + ms / 2500);
        this.after = easeInOut(Math.min(1, Math.max(0, (ms - 700) / 900)));
        this.view();
      }
      return ms < long;
    });
  }

  celebrate() {
    if (calm()) return;
    this.calmDown();
    const burst = () => {
      this.confetti.burst(new Vector3((Math.random() - 0.5) * 5, 1.6, far + 2), [...colours.map(({ hex }) => hex), "#fff3d6"], 80, 0.9);
      this.stadium.leap(1);
    };
    burst();
    this.party = setInterval(burst, 1100);
    setTimeout(() => this.calmDown(), 4200);
  }

  rest() {
    this.turn += 1;
    this.attacking = undefined;
  }

  calmDown() {
    clearInterval(this.party);
    this.party = undefined;
  }
}
