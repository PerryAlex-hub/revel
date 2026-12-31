import { CylinderGeometry, Matrix4, Mesh, MeshStandardMaterial, Quaternion, type Raycaster, Vector3 } from "three";
import type { Cloth, Finish } from "../profile.ts";
import { cardSheet, cardThick } from "../stage/cards.ts";
import { floor, Scenery } from "../stage/scenery.ts";
import { calm, easeInOut, type Stage } from "../stage/stage.ts";
import { canvas, texture } from "../stage/textures.ts";
import { back, inks, outlines, paintCard } from "./art.ts";
import { canPlay, type Card, shapes, size, type State, type Turn, unknown } from "./rules.ts";

type Pose = { at: Vector3; turn: Quaternion; scale: number };
type Item = { card: Card; mesh: Mesh; from: Pose; lift: number };
const down = new Vector3(0, -1, 0);
const flat = new Vector3(0, 1, 0);

function facing(face: Vector3, top: Vector3, spin = 0) {
  const z = face.clone().normalize();
  const x = new Vector3().crossVectors(top, z).normalize();
  const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, new Vector3().crossVectors(z, x), z));
  return turn.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), spin));
}

export class Table {
  readonly scenery: Scenery;
  private readonly stage: Stage;
  private readonly sheet = cardSheet(size + 1, 8, paintCard);
  private readonly paint = new MeshStandardMaterial({ map: this.sheet.map, roughness: 0.42, envMapIntensity: 0.7 });
  private readonly dim = new MeshStandardMaterial({ map: this.sheet.map, roughness: 0.6, color: "#8b8794", envMapIntensity: 0.4 });
  private readonly shapesOf = new Map<Card, Mesh["geometry"]>();
  private readonly deck: Mesh;
  private readonly tokens: Mesh[];
  private hands: Item[][] = [];
  private pile: Item[] = [];
  private spare: Mesh[] = [];
  private front = 0;
  private open = true;
  private over = false;
  private portrait = false;
  private playable: (card: Card) => boolean = () => false;
  private hovered?: Card;
  private spot = { deck: new Vector3(), pile: new Vector3() };

  constructor(stage: Stage) {
    this.stage = stage;
    this.scenery = new Scenery(stage);
    this.deck = new Mesh(this.geometry(unknown), this.paint);
    this.deck.castShadow = this.deck.receiveShadow = true;
    this.deck.quaternion.copy(facing(down, new Vector3(0, 0, -1)));
    this.tokens = shapes.map((_, shape) => {
      const map = texture(canvas(256, (context, n) => {
        context.fillStyle = "#fbf3e2";
        context.fillRect(0, 0, n, n);
        context.translate(n * 0.2, n * 0.2);
        context.scale(n / 40, n / 40);
        context.fillStyle = inks[shape];
        context.fill(new Path2D(outlines[shape]));
      }));
      const edge = new MeshStandardMaterial({ color: inks[shape], roughness: 0.35 });
      const token = new Mesh(new CylinderGeometry(0.95, 0.95, 0.22, 48), [edge, new MeshStandardMaterial({ map, roughness: 0.4 }), edge]);
      token.rotation.y = Math.PI / 2;
      token.castShadow = token.receiveShadow = true;
      token.visible = false;
      return token;
    });
    stage.scene.add(this.deck, ...this.tokens);
    void document.fonts.load('800 100px "Gabarito Variable"', "0123456789").catch(() => {}).then(() => this.repaint());
    stage.onLayout = (portrait, shape) => this.layout(portrait || shape < 1.05);
  }

  private repaint() {
    const fresh = cardSheet(size + 1, 8, paintCard);
    this.sheet.map.dispose();
    this.paint.map = this.dim.map = fresh.map;
    this.stage.redraw();
  }

  private geometry(card: Card) {
    const known = this.shapesOf.get(card);
    if (known) return known;
    const made = this.sheet.geometry(card === unknown ? back : card, back);
    this.shapesOf.set(card, made);
    return made;
  }

  private layout(portrait: boolean) {
    this.portrait = portrait;
    this.scenery.place(portrait ? { lantern: [-4.4, -8.4], plate: [0, -26], cup: [4.4, -8.4] } : { lantern: [-11.6, -6.6], plate: [-13, 3.6], cup: [12.6, -5.6] }, portrait ? 0.4 : -0.3);
    this.spot = { deck: new Vector3(-1.6, floor, -1.3), pile: new Vector3(1.5, floor, -1.3) };
    const wide = portrait ? 5.7 : 9.4;
    this.stage.points = [[-wide + 0.9, floor, portrait ? -10 : -6.6], [wide - 0.9, floor, portrait ? -10 : -6.6], [-wide, floor, 8.2], [wide, floor, 8.2]].map(([x, y, z]) => new Vector3(x, y, z));
    for (const token of this.tokens) token.position.copy(this.spot.pile).add(new Vector3(0, 0.12, 2.5));
    this.settle();
  }

  dress(cloth: Cloth, finish: Finish) {
    this.paint.roughness = 0.28 + finish.roughness * 0.5;
    this.scenery.dress(cloth);
  }

  private make(card: Card): Item {
    const mesh = this.spare.pop() ?? new Mesh();
    mesh.geometry = this.geometry(card);
    mesh.material = this.paint;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.visible = true;
    this.stage.scene.add(mesh);
    return { card, mesh, from: { at: new Vector3(), turn: new Quaternion(), scale: 1 }, lift: 0 };
  }

  private drop(item: Item) {
    item.mesh.visible = false;
    this.stage.scene.remove(item.mesh);
    this.spare.push(item.mesh);
  }

  private name(item: Item, card: Card) {
    item.card = card;
    item.mesh.geometry = this.geometry(card);
  }

  private seen = (who: number) => this.over || (who === this.front && this.open);

  show(state: State, front: number, open: boolean) {
    [this.front, this.open, this.over] = [front, open, state.phase === "over"];
    for (const item of [...this.hands.flat(), ...this.pile]) this.drop(item);
    this.hands = state.hands.map((hand, who) => hand.map((card) => this.make(this.seen(who) ? card : unknown)));
    this.pile = state.pile.slice(-5).map((card) => this.make(card));
    this.stack(state);
    this.allow(undefined);
  }

  private stack({ deck, asked }: State) {
    this.deck.visible = deck.length > 0;
    this.deck.scale.z = Math.max(1, deck.length);
    this.deck.position.copy(this.spot.deck).setY(floor + (cardThick * Math.max(1, deck.length)) / 2);
    this.tokens.forEach((token, shape) => (token.visible = shape === asked));
  }

  allow(state?: State) {
    this.playable = state ? (card) => canPlay(state, card) : () => false;
    for (const { mesh, card } of this.hands[this.front] ?? []) mesh.material = state && card !== unknown && !canPlay(state, card) ? this.dim : this.paint;
    this.settle();
  }

  private poseIn(who: number, i: number, count: number, item: Item): Pose {
    const seats = this.hands.length;
    const place = (who - this.front + seats) % seats;
    const middle = i - (count - 1) / 2;
    if (place === 0 && this.seen(who)) {
      const most = Math.max(this.portrait ? 7 : 13, Math.ceil(count / 3));
      const rows = Math.ceil(count / most);
      const row = Math.floor(i / most);
      const inRow = row === rows - 1 ? count - most * (rows - 1) : most;
      const gap = Math.min(1.72, ((this.portrait ? 11.2 : 18) - 2) / Math.max(1, most - 1, inRow - 1));
      const x = ((i % most) - (inRow - 1) / 2) * gap;
      const raise = (this.playable(item.card) ? 0.42 : 0) + (item.card === this.hovered ? 0.3 : 0);
      const tilt = new Vector3(0, 1, 0.62);
      const at = new Vector3(x, floor + 1 + raise * 0.6, 6.5 - (rows - 1 - row) * 2 + Math.abs(x) * 0.045 - raise * 0.8 + (rows > 1 ? 0.7 : 0)).addScaledVector(tilt, (i % most) * 0.07);
      return { at, turn: facing(tilt, new Vector3(0, 0.62, -1), -x * 0.012), scale: 1 };
    }
    const angle = place === 0 ? 0 : seats === 2 ? Math.PI : seats === 3 ? [0, 2.2, -2.2][place] : [0, Math.PI / 2, Math.PI, -Math.PI / 2][place];
    const out = place === 0 ? 6.4 : seats === 2 || (seats === 4 && place === 2) ? 5.9 : this.portrait ? 4.7 : 7.2;
    const along = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    const away = new Vector3(-Math.sin(angle), 0, Math.cos(angle));
    const gap = Math.min(0.62, 4.4 / Math.max(1, count - 1));
    const centre = away.clone().multiplyScalar(out);
    if (seats > 2 && place !== 0) centre.z = Math.min(centre.z, seats === 3 ? -5 : centre.z) - (seats === 4 && place !== 2 ? 1.3 : 0);
    const at = centre.addScaledVector(along, middle * gap).addScaledVector(away, middle * middle * 0.018).setY(floor + 0.05 + i * cardThick);
    const face = this.over ? flat : down;
    return { at, turn: facing(face, this.over ? new Vector3(0, 0, -1) : away.clone().negate(), this.over ? 0 : middle * 0.05), scale: place === 0 ? 1 : 0.8 };
  }

  private poses(): [Item, Pose][] {
    const found: [Item, Pose][] = [];
    this.hands.forEach((hand, who) => {
      const order = [...hand].sort((a, b) => a.card - b.card);
      order.forEach((item, i) => found.push([item, this.poseIn(who, i, order.length, item)]));
    });
    this.pile.forEach((item, i) => {
      const lean = (((item.card * 37) % 11) - 5) * 0.045;
      found.push([item, { at: this.spot.pile.clone().add(new Vector3(lean * 0.6, 0.05 + i * cardThick * 1.2, lean * 0.4)), turn: facing(flat, new Vector3(0, 0, -1), lean), scale: 1 }]);
    });
    return found;
  }

  private settle() {
    for (const [{ mesh }, { at, turn, scale }] of this.poses()) {
      mesh.position.copy(at);
      mesh.quaternion.copy(turn);
      mesh.scale.setScalar(scale);
    }
    this.stage.redraw(true);
  }

  private async glide(time = 420) {
    const moves = this.poses().map(([{ mesh }, to]) => ({ mesh, to, at: mesh.position.clone(), turn: mesh.quaternion.clone(), scale: mesh.scale.x, arc: Math.min(2.6, mesh.position.distanceTo(to.at) * 0.32) }));
    await this.stage.animate(calm() ? 1 : time, (t) => {
      const eased = easeInOut(t);
      for (const { mesh, to, at, turn, scale, arc } of moves) {
        mesh.position.lerpVectors(at, to.at, eased);
        mesh.position.y += Math.sin(eased * Math.PI) * arc;
        mesh.quaternion.slerpQuaternions(turn, to.turn, eased);
        mesh.scale.setScalar(scale + (to.scale - scale) * eased);
      }
    });
  }

  async play({ by, card }: Extract<Turn, { kind: "play" }>, after: State) {
    this.playable = () => false;
    this.hovered = undefined;
    const hand = this.hands[by];
    const at = Math.max(0, hand.findIndex((item) => item.card === card));
    const [item] = hand.splice(at, 1);
    this.name(item, card);
    for (const other of hand) other.mesh.material = this.paint;
    item.mesh.material = this.paint;
    this.pile.push(item);
    await this.glide();
    while (this.pile.length > 5) this.drop(this.pile.shift()!);
    this.stack(after);
    this.settle();
  }

  async take(who: number, count: number, after: State) {
    this.playable = () => false;
    const cards = after.hands[who].slice(after.hands[who].length - count);
    for (const card of cards) {
      const item = this.make(this.seen(who) ? card : unknown);
      item.mesh.position.copy(this.spot.deck).setY(floor + 0.1 + after.deck.length * cardThick);
      item.mesh.quaternion.copy(facing(down, new Vector3(0, 0, -1)));
      item.mesh.scale.setScalar(1);
      this.hands[who].push(item);
    }
    for (const { mesh } of this.hands[who]) mesh.material = this.paint;
    this.stack(after);
    await this.glide();
  }

  async face(state: State, front: number, open: boolean) {
    [this.front, this.open, this.over] = [front, open, state.phase === "over"];
    this.playable = () => false;
    this.hands.forEach((hand, who) => hand.forEach((item, i) => {
      this.name(item, this.seen(who) ? state.hands[who][i] : unknown);
      item.mesh.material = this.paint;
    }));
    await this.glide(360);
  }

  pick(ray: Raycaster): Card | "deck" | undefined {
    const mine = this.seen(this.front) ? this.hands[this.front] : [];
    const [hit] = ray.intersectObjects([...mine.map(({ mesh }) => mesh), this.deck]);
    if (!hit) return;
    return hit.object === this.deck ? "deck" : mine.find(({ mesh }) => mesh === hit.object)?.card;
  }

  hover(card?: Card) {
    if (card === this.hovered) return;
    this.hovered = card;
    void this.glide(110);
  }

  celebrate() {
    void this.scenery.celebrate({ at: new Vector3(0, 1.5, -1), spin: false });
  }
}

