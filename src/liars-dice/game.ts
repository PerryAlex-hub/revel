import { effects, knock } from "../audio/sound.ts";
import { does, Loop, wait } from "../play/loop.ts";
import { looks } from "../profile.ts";
import type { Stage } from "../stage/stage.ts";
import { type Action, type Event, table as rules } from "./online.ts";
import { type State, total } from "./rules.ts";
import { Table } from "./table.ts";

const talk = {
  bid: ["Believe me.", "I'm sure of it.", "Would I lie to you?", "Easy."],
  call: ["Liar!", "I don't believe you!", "Show me!"],
  caught: ["Okay, you got me.", "It was worth a try."],
  right: ["I told you!", "Never doubt me."],
};

export class Game extends Loop<State, Action, Event> {
  protected readonly name = "liars-dice";
  protected readonly rules = rules;
  private readonly table: Table;
  private covered = false;

  constructor(stage: Stage) {
    super();
    this.table = new Table(stage);
  }

  dress() {
    const { cloth, finish } = looks();
    this.table.dress(cloth, finish);
  }

  preview(state: State) {
    this.state = state;
    this.table.show(state, 0, [0]);
  }

  private get shared() {
    return this.people > 1;
  }

  private front({ players, turn }: State) {
    return this.shared ? turn : players.findIndex(({ bot }) => !bot);
  }

  protected arrange(state: State) {
    const front = this.front(state);
    this.covered = this.shared && state.phase !== "over";
    this.table.show(state, front, this.covered || state.phase === "over" ? [] : [front]);
  }

  protected ready(state: State) {
    if (!this.shared) return;
    this.covered = true;
    this.table.show(state, state.turn, []);
  }

  peek() {
    if (!this.covered) return;
    this.covered = false;
    knock(0.4, 0.6);
    void this.table.lift(this.state.turn, true);
    this.show();
  }

  protected show() {
    super.show({ covered: this.covered });
  }

  protected calm() {
    this.table.scenery.calmDown();
  }

  protected tense(state: State) {
    return total(state) <= state.players.length + 2;
  }

  protected async perform(event: Event, before: State, after: State, live: () => boolean) {
    const nameOf = (i: number) => before.players[i].name;
    if (event.kind === "bid") {
      effects.bid();
      this.table.write(event);
      this.speak(event.by, talk.bid);
      this.said = does(nameOf(event.by), `bid ${event.count} × ${event.face}`, `bids ${event.count} × ${event.face}`);
      this.show();
      if (this.shared) await this.table.lift(event.by, false);
      await wait(before.players[event.by].bot ? 1100 : 350);
      return;
    }
    const { by, bid, found, loser } = event;
    this.covered = false;
    this.onShout({ text: "Liar!", big: true });
    this.speak(by, talk.call);
    this.said = does(nameOf(by), `doubt ${nameOf(bid.by)}`, `doubts ${nameOf(bid.by) === "You" ? "you" : nameOf(bid.by)}`);
    this.show();
    await wait(700);
    if (!live()) return;
    knock(0.6, 0.5);
    await this.table.reveal(event, before.wild, (count) => live() && effects.hop(Math.min(count, 12)), live);
    if (!live()) return;
    this.table.write(bid, found);
    const honest = found >= bid.count;
    this.said = `There ${found === 1 ? "is" : "are"} ${found}. ${does(nameOf(loser), "lose", "loses")} a die`;
    this.show();
    if (before.players[loser].bot) effects.six();
    else effects.stuck();
    this.speak(bid.by, honest ? talk.right : talk.caught);
    await wait(1500);
    if (!live()) return;
    await this.table.lose(loser);
    await wait(500);
    if (!live()) return;
    if (after.dice[loser].length === 0) {
      this.said = does(nameOf(loser), "are out of the game", "is out of the game");
      effects.knockOut();
      this.show();
      await wait(900);
      if (!live()) return;
    }
    if (after.phase === "over") return;
    this.table.write();
    this.said = "New round";
    this.show();
    effects.rattle();
    const front = this.front(after);
    await this.table.shake(after, front);
    if (!live()) return;
    if (!this.shared && after.dice[front].length > 0) await this.table.lift(front, true);
  }

  protected winner = ({ phase, turn }: State) => (phase === "over" ? turn : undefined);

  protected earned({ dice, turn }: State, won: boolean) {
    return { extra: won ? dice[turn].length * 6 : 0, badges: won && dice[turn].length >= 3 ? ["liar"] : [] };
  }

  protected celebrate() {
    this.table.celebrate();
  }
}
