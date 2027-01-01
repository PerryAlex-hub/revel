import { effects, knock, rumble } from "../audio/sound.ts";
import { does, Loop, secure, wait } from "../play/loop.ts";
import { looks } from "../profile.ts";
import type { Stage } from "../stage/stage.ts";
import { chooseThrow, towards } from "./bot.ts";
import { fair, half, head, simulate } from "./lane.ts";
import { type Action, type Event, table as rules } from "./online.ts";
import { current, pins, rack, type State, winner } from "./rules.ts";
import { Table } from "./table.ts";

const talk = { strike: ["All down!", "Did you see that?", "Too easy."], gutter: ["My hand slipped.", "The floor is slippery!"], envy: ["Lucky!", "Show off!"] };
type Point = { x: number; z: number; high: number; time: number };

export class Game extends Loop<State, Action, Event> {
  protected readonly name = "bowling";
  protected readonly rules = rules;
  private readonly table: Table;
  private place = 0;
  private path: Point[] = [];
  private from = 0;

  constructor(stage: Stage) {
    super();
    this.table = new Table(stage);
    let heard = 0;
    this.table.onKnock = (strength) => {
      if (performance.now() - heard < 22) return;
      heard = performance.now();
      knock(0.35 + strength * 0.65, 1.1 + Math.random() * 1.1);
    };
    stage.grab = (kind, event, ray) => {
      if (!this.mine) {
        this.path = [];
        return;
      }
      const at = this.table.touches(ray);
      if (kind === "down") [this.path, this.from] = [[], this.place];
      const before = this.path.at(-1);
      const { x, z } = at && at.z > head ? at : { x: before?.x ?? 0, z: before?.z ?? 0 };
      this.path.push({ x, z, high: event.clientY / stage.camera.view!.fullHeight, time: event.timeStamp });
      if (kind === "up") this.release();
      else if (this.path[0].high - event.clientY / stage.camera.view!.fullHeight < 0.035) this.move(this.from + x - this.path[0].x);
    };
  }

  private release() {
    const end = this.path.at(-1)!;
    const low = this.path.reduce((best, point, i) => (point.high >= this.path[best].high ? i : best), 0);
    const flick = this.path.slice(low);
    this.path = [];
    const [start, rise, time] = [flick[0], flick[0].high - end.high, end.time - flick[0].time];
    if (rise < 0.05 || time > 1500 || start.z - end.z < 0.5) return;
    const slope = (end.x - start.x) / (start.z - end.z);
    const middle = flick[Math.floor(flick.length / 2)];
    const bow = middle.x - (start.x + slope * (start.z - middle.z));
    const curve = Math.abs(bow) < 0.06 ? 0 : Math.max(-1, Math.min(1, -bow * 2.4));
    const power = (rise / Math.max(30, time) - 0.0005) / 0.0024;
    const target = Math.max(-half - 1.5, Math.min(half + 1.5, this.place + slope * -head));
    const aimed = towards(0, 0, curve, 0);
    const bend = -aimed.place / -head;
    this.act({ kind: "bowl", thrown: fair({ place: this.place, slope: (target - this.place) / -head - bend, curve, power }) });
  }

  move(x: number) {
    if (!this.mine) return;
    this.place = Math.max(-1.6, Math.min(1.6, x));
    this.table.place(this.place, true);
  }

  nudge(by: number) {
    this.move(this.place + by);
  }

  roll() {
    this.act({ kind: "bowl", thrown: fair({ place: this.place, slope: 0, curve: 0, power: 0.55 }) });
  }

  dress() {
    const { cloth, finish } = looks();
    this.table.dress(cloth, finish);
  }

  preview(state: State) {
    this.state = state;
    this.table.colour(0);
    this.table.stand(state.standing);
    this.table.place(0);
    this.table.rest();
  }

  protected choose(state: State): Action {
    return { kind: "bowl", thrown: chooseThrow(state, secure) };
  }

  protected arrange(state: State) {
    this.table.colour(state.turn);
    this.table.stand(state.standing);
    this.table.place(0);
    this.table.rest();
  }

  protected ready({ players, turn }: State) {
    this.place = 0;
    this.path = [];
    this.table.colour(turn);
    this.table.place(0, !players[turn].bot);
  }

  protected calm() {
    this.table.calmDown();
  }

  protected tense(state: State) {
    return current(state) === state.most - 1;
  }

  protected async perform({ by, thrown, down }: Event, before: State, after: State, live: () => boolean) {
    const { name, bot } = before.players[by];
    const fresh = before.standing.length === pins;
    this.table.place(thrown.place);
    knock(0.7, 0.3);
    const hush = rumble(1.4);
    const run = simulate(thrown, before.standing);
    let met = false;
    await this.table.roll(run, before.standing, live, () => {
      if (!live() || met) return;
      met = true;
      if (run.gutter !== undefined) effects.wounded();
      else if (down.length > 0) knock(1, 0.55);
      setTimeout(hush, run.gutter === undefined ? 260 : 900);
    });
    hush();
    if (!live()) return;
    const left = before.standing.filter((pin) => !down.includes(pin));
    if (left.length === 0) {
      this.onShout({ text: fresh ? "Strike!" : "Spare!", big: true });
      if (fresh) effects.strike();
      else effects.home();
      this.table.burst();
      this.speak(by, talk.strike);
      if (!bot) this.speak(before.players.findIndex((player) => player.bot), talk.envy);
      this.said = does(name, fresh ? "got a strike" : "got a spare", fresh ? "got a strike" : "got a spare");
    } else if (run.gutter !== undefined) {
      this.onShout({ text: "Gutter ball!", big: true });
      this.speak(by, talk.gutter);
      this.said = does(name, "missed them all", "missed them all");
    } else {
      effects.hop(down.length);
      this.said = does(name, `knocked down ${down.length}`, `knocked down ${down.length}`);
    }
    this.show({ state: { ...after, turn: by, phase: "play" } });
    await wait(left.length === 0 ? 1100 : 750);
    if (!live()) return;
    if (after.phase === "over") return;
    await this.table.tidy(left, after.standing, after.turn);
  }

  protected winner = (state: State) => (state.phase === "over" ? winner(state) : undefined);

  protected earned({ frames, players }: State, won: boolean) {
    const mine = frames[players.findIndex(({ bot }) => !bot)].flat();
    const strikes = mine.filter((count) => count === rack.length).length;
    const three = mine.some((count, i) => [count, mine[i + 1], mine[i + 2]].every((each) => each === pins));
    return { extra: strikes * 4 + (won ? 8 : 0), badges: three ? ["turkey"] : [] };
  }

  protected celebrate() {
    this.table.celebrate();
  }
}
