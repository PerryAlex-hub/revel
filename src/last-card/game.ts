import { effects } from "../audio/sound.ts";
import { does, Loop, wait } from "../play/loop.ts";
import { looks } from "../profile.ts";
import type { Stage } from "../stage/stage.ts";
import { type Action, table as rules } from "./online.ts";
import { canPlay, isMask, names, numberOf, shapes, type State, type Turn } from "./rules.ts";
import { Table } from "./table.ts";

const talk = {
  two: ["Eat that!", "Two for you.", "Sorry o!"],
  market: ["Everybody, go to market!", "Shopping time!"],
  last: ["Last card!", "One more and I'm done."],
  draw: ["Ah, market.", "I'm coming back stronger."],
};

export class Game extends Loop<State, Action, Turn> {
  protected readonly name = "last-card";
  protected readonly rules = rules;
  private readonly table: Table;
  private asking?: number;
  private last = -1;

  constructor(stage: Stage) {
    super();
    this.table = new Table(stage);
    const free = () => this.mine && !this.covered;
    stage.onPoint = (ray) => {
      const card = ray && free() ? this.table.pick(ray) : undefined;
      this.table.hover(typeof card === "number" && canPlay(this.state, card) ? card : undefined);
    };
    stage.onTap = (ray) => {
      if (!free()) return;
      const card = this.table.pick(ray);
      if (card === "deck") this.draw();
      else if (card !== undefined) this.use(card);
    };
  }

  dress() {
    const { cloth, finish } = looks();
    this.table.dress(cloth, finish);
  }

  preview(state: State) {
    this.state = state;
    this.table.show(state, 0, true);
  }

  use(card: number) {
    if (!canPlay(this.state, card)) {
      effects.stuck();
      this.said = this.state.owed > 0 ? "Only another 2 can answer that" : "That card doesn't match";
      this.show();
      return;
    }
    this.asking = isMask(card) ? card : undefined;
    if (this.asking === undefined) this.act({ kind: "play", card });
    else this.show();
  }

  want(shape?: number) {
    const card = this.asking;
    this.asking = undefined;
    if (shape === undefined || card === undefined) this.show();
    else this.act({ kind: "play", card, asked: shape });
  }

  draw() {
    this.asking = undefined;
    this.act({ kind: "draw" });
  }

  protected show() {
    super.show({ card: this.asking });
  }

  protected arrange(state: State) {
    this.asking = undefined;
    this.covered = this.shared && state.phase !== "over";
    this.table.show(state, this.front(state), !this.covered);
  }

  protected ready(state: State) {
    if (!state.players[state.turn].bot) this.said = "";
    if (this.shared && state.turn !== this.last) {
      this.covered = true;
      void this.table.face(state, state.turn, false);
    } else if (!state.players[state.turn].bot) this.table.allow(state);
    this.last = state.turn;
  }
  protected uncover() {
    void this.table.face(this.state, this.state.turn, true).then(() => !this.covered && this.mine && this.table.allow(this.state));
  }

  protected calm() {
    this.last = -1;
    this.table.scenery.calmDown();
  }

  protected tense({ hands }: State) {
    return hands.some(({ length }) => length < 3);
  }

  protected async perform(turn: Turn, before: State, after: State, live: () => boolean) {
    const nameOf = (i: number) => before.players[i].name;
    const { by } = turn;
    if (turn.kind === "draw") {
      const { count } = turn.drew[0];
      this.said = count === 1 ? does(nameOf(by), "pick a card", "picks a card") : does(nameOf(by), `pick ${count} cards`, `picks ${count} cards`);
      this.show();
      effects.card();
      if (count > 1) this.speak(by, talk.draw);
      await this.table.take(by, count, after);
      await wait(count > 1 ? 500 : 200);
      return;
    }
    effects.card();
    await this.table.play(turn, after);
    if (!live()) return;
    const number = numberOf(turn.card);
    const special = number && names[number];
    if (turn.asked !== undefined) {
      this.said = does(nameOf(by), `ask for a ${shapes[turn.asked]}`, `asks for a ${shapes[turn.asked]}`);
      effects.enter();
    } else if (special && after.phase !== "over") {
      this.onShout({ text: `${number === 2 ? `Pick ${{ 2: "two", 4: "four", 6: "six", 8: "eight" }[after.owed] ?? after.owed}` : special}!`, big: true });
      effects.dead();
      this.said = number === 5 ? does(nameOf((by + 1) % before.players.length), "miss a turn", "misses a turn") : "";
      if (number === 2) this.speak(by, talk.two);
      if (number === 7) this.speak(by, talk.market);
    }
    this.show();
    for (const { who, count } of turn.drew) {
      effects.card();
      await this.table.take(who, count, after);
      if (!live()) return;
    }
    if (after.hands[by].length === 1) {
      this.said = `Last card! ${does(nameOf(by), "have", "has")} one left`;
      effects.six();
      if (!special) this.onShout({ text: "Last card!", big: true });
      this.speak(by, talk.last);
      this.show();
      await wait(500);
    }
    if (after.phase === "over") {
      if (live()) await this.table.face(after, this.front(before), true);
      return;
    }
    await wait(before.players[by].bot ? 550 : 200);
  }

  protected winner = ({ phase, turn }: State) => (phase === "over" ? turn : undefined);

  protected earned({ hands }: State, won: boolean) {
    const most = Math.max(...hands.map(({ length }) => length));
    return { extra: won ? hands.flat().length * 2 : 0, badges: won && most >= 5 ? ["clean"] : [] };
  }

  protected celebrate() {
    this.table.celebrate();
  }
}
