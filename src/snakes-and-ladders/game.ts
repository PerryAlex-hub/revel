import { effects, knock } from "../audio/sound.ts";
import { does, Loop, wait } from "../play/loop.ts";
import { looks } from "../profile.ts";
import type { Stage } from "../stage/stage.ts";
import { last } from "./layout.ts";
import { type Action, table as rules } from "./online.ts";
import type { State, Turn } from "./rules.ts";
import { Table } from "./table.ts";

const talk = { climb: ["Up we go!", "See you at the top."], bite: ["Who put that there?", "My leg!"], laugh: ["Eyah, sorry!", "Mind the snake!"] };

export class Game extends Loop<State, Action, Turn> {
  protected readonly name = "snakes-and-ladders";
  protected readonly rules = rules;
  private readonly table: Table;

  constructor(stage: Stage) {
    super();
    this.table = new Table(stage);
    this.table.dice.onKnock = (strength) => knock(strength);
    stage.onTap = (ray) => this.mine && this.table.tapsTray(ray) && this.act({ kind: "roll" });
  }

  dress() {
    const { cloth, finish } = looks();
    this.table.dress(cloth, finish);
  }

  preview(state: State) {
    this.state = state;
    this.table.frameBoard(true);
    this.table.show(state);
  }

  protected arrange(state: State) {
    this.table.show(state);
  }

  protected frame(over: boolean) {
    this.table.frameBoard(over);
  }

  protected ready({ turn }: State) {
    this.table.point(turn);
  }

  protected calm() {
    this.table.scenery.calmDown();
  }

  protected tense({ places }: State) {
    return places.some((place) => place >= 80);
  }

  protected async perform(event: Turn, before: State, after: State, live: () => boolean) {
    await this.table.dice.roll([event.die]);
    if (!live()) return;
    if (event.die === 6) effects.six();
    await this.table.walk(event, after, (kind, step) => {
      if (!live()) return;
      effects[kind](step);
      if (kind === "hop") return;
      this.onShout({ text: kind === "climb" ? "Up!" : "Ouch!", big: true });
      this.speak(event.by, talk[kind]);
      if (kind === "bite") this.speak(before.players.findIndex(({ bot }, i) => bot && i !== event.by), talk.laugh);
    });
    if (!live()) return;
    const { name } = before.players[event.by];
    const stop = event.path.at(-1)!;
    if (event.jump !== undefined) this.said = event.jump > stop ? does(name, `climbed to ${event.jump}`, `climbed to ${event.jump}`) : does(name, `slid down to ${event.jump}`, `slid down to ${event.jump}`);
    else if (event.path.includes(last) && stop !== last) this.said = does(name, "bounced back", "bounced back");
    if (after.phase === "over") this.table.cheer(event.by);
    else if (after.turn === event.by) this.said = does(name, "rolled a 6. Roll again", "rolled a 6 and rolls again");
    this.show();
    if (this.said) await wait(700);
  }

  protected winner = ({ phase, turn }: State) => (phase === "over" ? turn : undefined);

  protected earned({ bites, turn }: State, won: boolean) {
    return { extra: won ? 6 : 0, badges: won && bites[turn] === 0 ? ["climber"] : [] };
  }

  protected celebrate() {
    void this.table.scenery.celebrate();
  }
}
