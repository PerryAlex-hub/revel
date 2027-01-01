import { effects, knock, roar } from "../audio/sound.ts";
import { does, Loop, wait } from "../play/loop.ts";
import { looks } from "../profile.ts";
import type { Stage } from "../stage/stage.ts";
import { ballSize, bar, fairDive, fairShot, far, fly, type Shot, type Spot } from "./flight.ts";
import { type Action, type Event, table as rules } from "./online.ts";
import { goals, kicksOf, type State, sudden, winner } from "./rules.ts";
import { Table } from "./table.ts";

const talk = { scored: ["Too easy!", "You went the wrong way!", "Did you see it?"], saved: ["Not today!", "I knew it!", "These hands!"], missed: ["The ball is too light!", "Who moved the goal?"] };
type Point = Spot & { px: number; py: number; time: number };

export class Game extends Loop<State, Action, Event> {
  protected readonly name = "penalty-shootout";
  protected readonly rules = rules;
  private readonly table: Table;
  private path: Point[] = [];
  private spot?: Spot;

  constructor(stage: Stage) {
    super();
    this.table = new Table(stage);
    this.table.onSound = (sound) => {
      if (sound === "step") knock(0.16, 0.3);
      else effects[sound === "kick" ? "kick" : sound === "goal" ? "net" : sound === "post" ? "clang" : sound === "saved" ? "gloves" : "wounded"]();
      if (sound === "goal") roar(1);
      else if (sound !== "step" && sound !== "kick") roar(0.45);
    };
    stage.grab = (kind, event, ray) => {
      if (!this.mine || this.covered) {
        this.path = [];
        return;
      }
      if (kind === "down") this.path = [];
      const spot = this.table.point(ray);
      if (!spot || (kind !== "down" && this.path.length === 0)) return;
      if (this.state.phase === "dive") {
        this.path = [{ ...spot, px: 0, py: 0, time: 0 }];
        this.move(spot);
        if (kind === "up" && event.type === "pointerup") this.go();
        return;
      }
      const high = spot.y > bar - 0.3 ? bar - 0.3 + (spot.y - bar + 0.3) * 0.25 : spot.y;
      const ground = spot.y < ballSize ? this.table.ground(ray) : undefined;
      const aimed = ground ? { x: ground.z < -0.6 ? (ground.x * far) / ground.z : 0, y: ballSize } : { x: spot.x, y: high };
      this.path.push({ ...aimed, px: event.clientX, py: event.clientY, time: event.timeStamp });
      const risen = (this.path[0].py - event.clientY) / stage.camera.view!.fullHeight;
      if (kind === "up") {
        if (risen > 0.06 && event.type === "pointerup") this.release(stage.camera.view!.fullHeight);
        else this.table.aim();
        this.path = [];
      } else this.table.aim(risen > 0.06 ? fairShot(aimed) : undefined);
    };
  }

  private release(tall: number) {
    const [start, end] = [this.path[0], this.path.at(-1)!];
    const recent = this.path.find(({ time }) => end.time - time < 220) ?? start;
    const speed = Math.hypot(end.px - recent.px, end.py - recent.py) / tall / Math.max(30, end.time - recent.time);
    const middle = this.path[Math.floor(this.path.length / 2)];
    const along = (start.py - middle.py) / Math.max(1, start.py - end.py);
    const bow = (middle.px - start.px - (end.px - start.px) * along) / tall;
    this.act({ kind: "shoot", shot: fairShot({ x: end.x, y: end.y, curve: Math.abs(bow) < 0.012 ? 0 : bow * 16, power: (speed - 0.0004) / 0.0026 }) });
  }

  private move(spot: Spot) {
    this.spot = this.state.phase === "dive" ? fairDive(spot) : fairShot(spot);
    this.table.aim(this.spot);
  }

  nudge(across: number, up: number) {
    if (!this.mine || this.covered) return;
    const from = this.spot ?? { x: 0, y: 1 };
    const side = this.state.phase === "dive" ? -1 : 1;
    this.move({ x: from.x + across * side, y: from.y + up });
  }

  go(spot = this.spot ?? { x: 0, y: 1 }) {
    if (!this.mine || this.covered) return;
    if (this.state.phase === "dive") this.act({ kind: "dive", spot: fairDive(spot) });
    else this.act({ kind: "shoot", shot: fairShot({ ...spot, curve: 0, power: 0.5 } as Shot) });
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
    [this.spot, this.path, this.said] = [undefined, [], ""];
    this.covered = this.shared && state.phase === "dive";
    if (state.phase === "dive" || this.shared) this.setUp(state);
  }

  protected calm() {
    this.table.calmDown();
    this.table.rest();
  }

  protected tense(state: State) {
    return sudden(state) || state.kicks.length >= state.most * 2 - 2;
  }

  protected async perform(event: Event, before: State, after: State, live: () => boolean) {
    const nameOf = (i: number) => before.players[i].name;
    this.table.aim();
    if (event.kind === "dive") {
      if (!before.players[event.by].bot) effects.tap();
      await wait(this.shared ? 250 : 120);
      return;
    }
    const { by, ending, shot, dive } = event;
    const keeper = 1 - by;
    await this.table.runUp(live);
    if (!live()) return;
    const flight = fly(shot, dive, ending);
    await this.table.strike(flight, event, live, () => {
      if (!live()) return;
      this.onShout({ text: { goal: "Goal!", saved: flight.caught ? "Caught!" : "Saved!", post: "Off the post!", wide: shot.y > bar ? "Over the bar!" : "Wide!" }[ending], big: true });
      this.said = ending === "goal" ? does(nameOf(by), "scored", "scored") : ending === "saved" ? does(nameOf(keeper), "saved it", "saved it") : does(nameOf(by), "missed", "missed");
      if (ending === "goal") this.speak(by, talk.scored);
      else if (ending === "saved") this.speak(keeper, talk.saved);
      else this.speak(by, talk.missed);
      this.show({ state: { ...before, kicks: after.kicks } });
    });
    if (!live()) return;
    await this.table.react(event, flight.caught, live);
    if (!live() || after.phase === "over") return;
    if (sudden(after) && !sudden(before)) {
      this.onShout({ text: "Sudden death!", big: true });
      effects.whistle();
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
