import { does, Loop, wait } from "../play/loop.ts";
import { looks } from "../profile.ts";
import type { Stage } from "../stage/stage.ts";
import { ballSize, bar, diveTo, fairDive, fairShot, half, judge, type Shot, type Spot } from "./flight.ts";
import { type Action, type Event, table as rules } from "./online.ts";
import { goals, kicksOf, type State, sudden, winner } from "./rules.ts";
import { type Clips, Crowd, loadSounds } from "./sounds.ts";
import { bendOf, type Point } from "./stroke.ts";
import { type Cast, gather, Table } from "./table.ts";

const talk = { scored: ["Too easy!", "You went the wrong way!", "Did you see it?"], saved: ["Not today!", "I knew it!", "These hands!"], missed: ["The ball is too light!", "Who moved the goal?"] };
const swing = 2100;
const patience = 230;
const slowly = 1.8;
const follows = 1.25;
export class Game extends Loop<State, Action, Event> {
  onPower: (power?: number) => void = () => {};
  protected readonly name = "penalty-shootout";
  protected readonly rules = rules;
  private readonly stage: Stage;
  private readonly table: Table;
  private readonly crowd: Crowd;
  private path: Point[] = [];
  private spot: Spot = { x: 0, y: 1 };
  private bend = 0;
  private foot = 0;
  private charging = 0;
  private holding = false;

  constructor(stage: Stage, cast: Cast, clips: Clips) {
    super();
    this.stage = stage;
    this.table = new Table(stage, cast);
    this.crowd = new Crowd(clips);
    this.table.onSound = (sound, strength) => this.crowd.hear(sound, strength);
    stage.grab = (kind, event) => {
      const keeping = this.table.guarding;
      if (this.covered || this.state.phase === "over" || (!keeping && !this.mine)) {
        this.path = [];
        return;
      }
      if (kind === "down") this.path = [];
      if (kind !== "down" && this.path.length === 0) return;
      this.path.push({ x: event.clientX, y: event.clientY, time: event.timeStamp });
      const lifted = kind === "up" && event.type === "pointerup";
      if (keeping) this.keep(kind, lifted);
      else this.pull(kind, lifted);
      if (kind === "up") this.path = [];
    };
  }

  start(state: State, link?: Parameters<Loop<State, Action, Event>["start"]>[1]) {
    this.crowd.arrive();
    super.start(state.phase === "dive" && !state.shot ? { ...state, phase: "shoot", turn: state.kicker } : state, link);
  }

  stop() {
    super.stop();
    this.crowd.leave();
  }

  private get tall() {
    return this.stage.camera.view?.fullHeight ?? innerHeight;
  }

  private target(finger: Point, start: Point): Spot {
    const ball = this.table.ballOnScreen();
    const aimed = this.table.point(this.stage.cast(ball.x + (finger.x - start.x) * follows, ball.y + (finger.y - start.y) * follows)) ?? this.spot;
    const edge = bar - 0.25;
    return { x: aimed.x, y: Math.max(ballSize, aimed.y > edge ? edge + (aimed.y - edge) * 0.35 : aimed.y) };
  }

  private pull(kind: "down" | "move" | "up", lifted: boolean) {
    const [start, end] = [this.path[0], this.path.at(-1)!];
    if (kind === "down") {
      this.charge(start.time);
      return;
    }
    const risen = (start.y - end.y) / this.tall;
    this.holding = risen > 0.045;
    if (this.holding) {
      this.spot = this.target(end, start);
      this.bend = bendOf(this.path);
    }
    if (kind === "move") return;
    const power = this.power;
    this.charging = 0;
    this.onPower();
    this.table.aim();
    if (!this.holding || !lifted) return;
    if (end.time - start.time > patience) this.shoot({ ...this.spot, curve: this.bend, power });
    else this.flick(start, end);
  }

  private flick(start: Point, end: Point) {
    const speed = Math.hypot(end.x - start.x, end.y - start.y) / this.tall / Math.max(30, end.time - start.time);
    this.shoot({ ...this.spot, curve: this.bend, power: 0.25 + (speed - 0.0006) / 0.0032 });
  }

  private get power() {
    const held = Math.max(0, performance.now() - this.charging - patience);
    return (1 - Math.cos((held / swing) * Math.PI * 2)) / 2;
  }

  private charge(since: number) {
    this.charging = since;
    void this.stage.every(() => {
      if (!this.charging || !this.mine) return false;
      if (this.holding && performance.now() - this.charging > patience) {
        const { power } = this;
        this.onPower(power);
        this.table.aim(fairShot({ ...this.spot, curve: this.bend, power }));
      }
      return true;
    });
  }

  private shoot(shot: Shot) {
    this.charging = 0;
    this.holding = false;
    this.onPower();
    this.table.aim();
    this.act({ kind: "shoot", shot: fairShot(shot) });
  }

  private keep(kind: "down" | "move" | "up", lifted: boolean) {
    const [start, end] = [this.path[0], this.path.at(-1)!];
    if (kind === "down") this.foot = this.table.stood;
    const spotOf = ({ x, y }: Point) => this.table.point(this.stage.cast(x, y)) ?? { x: 0, y: 1 };
    const recent = this.path.find(({ time }) => end.time - time < 90)!;
    const [dx, dy] = [end.x - recent.x, recent.y - end.y];
    const far = Math.hypot(dx, dy);
    const flicked = far > this.tall * 0.03 && far / Math.max(16, end.time - recent.time) > this.tall * 0.00075;
    const tapped = lifted && end.time - start.time < 300 && Math.hypot(end.x - start.x, end.y - start.y) < 14;
    if (this.canDive) {
      if (flicked) return this.leap(diveTo(Math.atan2(dy, -dx), this.table.stood));
      if (tapped) return this.leap(spotOf(end));
    }
    if (tapped) this.table.walk(spotOf(end).x);
    else if (kind === "move") this.table.walk(this.foot + (spotOf(end).x - spotOf(start).x) * 1.2);
  }

  private get canDive() {
    return this.mine && this.state.phase === "dive" && Boolean(this.table.part);
  }

  private leap(spot: Spot) {
    if (!this.canDive) return;
    const dive = fairDive({ ...spot, when: this.table.part, from: this.table.stood });
    this.path = [];
    this.table.dive(dive);
    this.act({ kind: "dive", dive });
  }

  curl(way: number) {
    if (!this.mine || this.covered || this.state.phase === "dive") return;
    this.bend = Math.max(-1, Math.min(1, this.bend + way));
    this.nudge(0, 0);
  }

  step(way: number) {
    if (!this.covered && this.table.guarding) this.table.walk(way === 0 ? this.table.stood : way * 9);
  }

  nudge(across: number, up: number) {
    if (!this.mine || this.covered) return;
    if (this.state.phase === "dive") this.leap(across === 0 && up === 0 ? { x: this.table.stood, y: 1 } : diveTo(Math.atan2(up, -across), this.table.stood));
    else {
      this.spot = fairShot({ x: this.spot.x + across, y: this.spot.y + up, curve: 0, power: 0 });
      if (!this.charging) this.table.aim(fairShot({ ...this.spot, curve: this.bend, power: 0.3 }));
    }
  }

  go() {
    if (!this.mine || this.covered || this.state.phase === "dive") return;
    if (this.charging) this.shoot({ ...this.spot, curve: this.bend, power: this.power });
    else {
      this.holding = true;
      this.charge(performance.now());
    }
  }

  pick({ x, y }: Spot) {
    if (!this.mine || this.covered) return;
    if (this.canDive) this.leap({ x: this.table.stood - x, y });
    else if (this.state.phase === "dive") this.table.walk(-x);
    else this.shoot({ x, y, curve: this.bend, power: 0.5 });
  }

  dress() {
    const { cloth, finish } = looks();
    this.table.dress(cloth, finish);
  }

  preview(state: State) {
    this.state = state;
    this.table.set("kicker", state.kicker);
  }

  private setUp(state: State) {
    const watching = this.shared ? state.turn : state.players.findIndex(({ bot }) => !bot);
    this.table.set(watching === state.kicker ? "kicker" : "keeper", state.kicker, kicksOf(state, state.kicker));
  }

  protected arrange(state: State) {
    this.covered = this.shared && state.phase === "dive";
    this.setUp(state);
  }

  protected ready(state: State) {
    [this.charging, this.holding, this.bend, this.said] = [0, false, 0, ""];
    if (!this.table.guarding) this.path = [];
    if (state.phase === "shoot") {
      this.spot = { x: 0, y: 1 };
      this.setUp(state);
      this.crowd.whistle();
      return;
    }
    this.covered = this.shared;
    if (this.shared) this.setUp(state);
    else this.attack(state);
  }

  protected uncover() {
    this.attack(this.state);
  }

  private attack({ shot, players, turn }: State) {
    const round = this.state;
    const keeping = !players[turn].bot;
    this.crowd.expect();
    this.table.attack(shot!, {
      slow: keeping || this.link ? slowly : 1.25,
      live: () => this.state === round,
      arrived: () => keeping && this.leap({ x: this.table.stood, y: 1 }),
    });
  }

  protected calm() {
    this.charging = 0;
    this.table.aim();
    this.table.calmDown();
    this.table.rest();
  }

  protected tense(state: State) {
    return sudden(state) || state.kicks.length >= state.most * 2 - 2;
  }

  protected async perform(event: Event, before: State, after: State, live: () => boolean) {
    if (event.kind === "shoot") return;
    const nameOf = (i: number) => before.players[i].name;
    const { by, ending, shot, dive } = event;
    const keeper = 1 - by;
    await this.table.settle(event, (caught) => {
      if (!live()) return;
      this.onShout({ text: { goal: "Goal!", saved: caught ? "Caught!" : "Saved!", post: shot.y > bar - 0.15 && Math.abs(shot.x) < half - 0.15 ? "Off the bar!" : "Off the post!", wide: shot.y > bar ? "Over the bar!" : "Wide!" }[ending], big: true });
      this.said = ending === "goal" ? does(nameOf(by), "scored", "scored") : ending === "saved" ? does(nameOf(keeper), "saved it", "saved it") : does(nameOf(by), "missed", "missed");
      if (ending === "goal" && !before.players[keeper].bot && judge(shot, { ...dive, when: 0 }) === "saved") this.said = "So close! Dive a little sooner";
      if (ending === "goal") this.speak(by, talk.scored);
      else if (ending === "saved") this.speak(keeper, talk.saved);
      else this.speak(by, talk.missed);
      this.show({ state: { ...before, kicks: after.kicks } });
    });
    if (!live()) return;
    if (after.phase === "over") {
      this.crowd.whistle(3);
      return;
    }
    if (sudden(after) && !sudden(before)) {
      this.onShout({ text: "Sudden death!", big: true });
      await wait(1100);
    }
  }

  protected winner = winner;

  protected earned(state: State, won: boolean) {
    const me = state.players.findIndex(({ bot }) => !bot);
    const saves = kicksOf(state, 1 - me).filter(({ ending }) => ending === "saved").length;
    const mine = kicksOf(state, me);
    const scored = goals(state, me);
    return { extra: scored * 3 + saves * 5 + (won ? 8 : 0), badges: [...(saves >= 3 ? ["hands"] : []), ...(mine.length >= 3 && scored === mine.length ? ["ice"] : [])] };
  }

  protected celebrate() {
    this.table.celebrate();
  }
}

export async function prepare(): Promise<new (stage: Stage) => Game> {
  const [cast, clips] = await Promise.all([gather(), loadSounds()]);
  return class extends Game {
    constructor(stage: Stage) {
      super(stage, cast, clips);
    }
  };
}
