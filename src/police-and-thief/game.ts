import { effects, knock } from "../audio/sound.ts";
import { does, Loop, wait } from "../play/loop.ts";
import { looks } from "../profile.ts";
import type { Stage } from "../stage/stage.ts";
import { type Action, type Event, table as rules } from "./online.ts";
import { houses, type State, steps, winner } from "./rules.ts";
import { Table } from "./table.ts";

const talk = { police: ["I can hear you.", "You can't hide for long.", "I know this town."], close: ["That was close!", "Too slow!", "Behind you!"], caught: ["Okay, okay! I give up.", "How did you find me?"] };

export class Game extends Loop<State, Action, Event> {
  protected readonly name = "police-and-thief";
  protected readonly rules = rules;
  private readonly table: Table;

  constructor(stage: Stage) {
    super();
    this.table = new Table(stage);
    const house = (ray?: Parameters<Stage["onTap"]>[0]) => {
      const at = ray && this.mine && !this.covered ? this.table.pick(ray) : undefined;
      return at !== undefined && this.open(this.state).includes(at) ? at : undefined;
    };
    stage.onPoint = (ray) => this.table.aim(house(ray));
    stage.onTap = (ray) => {
      const at = house(ray);
      if (at !== undefined) this.act({ kind: "go", house: at });
    };
  }

  private open({ phase, path }: State) {
    return phase === "move" ? steps(path) : Array.from({ length: houses }, (_, i) => i);
  }

  private sees(state: State) {
    return state.phase === "over" || (this.front(state) === state.thief && !this.covered);
  }

  dress() {
    const { cloth, finish } = looks();
    this.table.dress(cloth, finish);
  }

  preview(state: State) {
    this.state = state;
    this.table.show(state, true);
  }

  protected arrange(state: State) {
    this.covered = this.shared && state.phase !== "over";
    this.table.show(state, this.sees(state));
  }

  protected ready(state: State) {
    const { bot } = state.players[state.turn];
    if (this.shared) {
      this.covered = true;
      this.table.reveal(false);
    } else if (!bot && state.phase === "move") this.table.allow(this.open(state));
  }

  protected uncover() {
    const { state } = this;
    this.table.reveal(this.sees(state), state.path);
    if (state.phase === "move") this.table.allow(this.open(state));
  }

  protected calm() {
    this.table.scenery.calmDown();
  }

  protected tense({ searches, most }: State) {
    return (searches.at(-1)?.far ?? 9) < 2 || searches.length >= most - 2;
  }

  protected async perform(event: Event, before: State, after: State, live: () => boolean) {
    const nameOf = (i: number) => before.players[i].name;
    const { by } = event;
    if (event.kind === "move") {
      this.said = event.first ? does(nameOf(by), "are hiding in the town", "is hiding in the town") : does(nameOf(by), "sneak through the dark", "sneaks through the dark");
      this.show();
      for (let i = 0; i < 3; i++) setTimeout(() => live() && effects.step(), i * 190);
      if (this.front(before) === before.thief) await this.table.sneak(after.path);
      else await wait(650);
      if (this.shared && live()) {
        await wait(500);
        this.table.reveal(false);
      }
      return;
    }
    const { house, far, ago, found, end } = event;
    this.said = does(nameOf(by), "search a house", "searches a house");
    this.show();
    for (let i = 0; i < 4; i++) setTimeout(() => live() && effects.step(), i * 180);
    await this.table.patrol(house);
    if (!live()) return;
    knock(0.8, 0.5);
    await wait(350);
    if (!live()) return;
    if (found) {
      this.onShout({ text: "Caught!", big: true });
      this.said = does(nameOf(by), "caught the thief!", "caught the thief!");
      effects.whistle();
      this.speak(before.thief, talk.caught);
      this.show();
      this.table.reveal(true, end!.path);
      await this.table.caught();
      await wait(700);
    } else {
      this.table.clues([...before.searches, { house, far, ago }]);
      if (ago === undefined) effects.wounded();
      else effects.dead();
      this.said = `${ago === undefined ? "Nobody home" : ago === 1 ? "Fresh footprints, from last night" : `Footprints, from ${ago} nights ago`}. The thief is ${far} ${far === 1 ? "street" : "streets"} away`;
      if (far === 1) this.speak(before.thief, talk.close);
      else this.speak(by, talk.police);
      this.show();
      await wait(end ? 1200 : before.players[by].bot ? 1100 : 1300);
    }
    if (!end || !live()) return;
    if (!found) {
      this.onShout({ text: "Got away!", big: true });
      this.said = does(nameOf(before.thief), "got away with it!", "got away with it!");
      effects.home();
      this.show();
      await wait(900);
      if (!live()) return;
    }
    this.said = "This is where the thief went";
    this.show();
    await this.table.replay(end.path, effects.step, live);
    await wait(700);
    if (!live() || after.phase === "over") return;
    this.table.show(after, false);
    this.said = `Swap! Now ${does(nameOf(after.thief), "are", "is")} the thief`;
    effects.enter();
    this.show();
    await wait(1300);
  }

  protected winner = winner;

  protected earned({ nights, players, most }: State, won: boolean) {
    const me = players.findIndex(({ bot }) => !bot);
    return { extra: nights[me] * 3 + (won ? 10 : 0), badges: [...(nights[1 - me] < 3 ? ["badge"] : []), ...(nights[me] === most ? ["shadow"] : [])] };
  }

  protected celebrate() {
    this.table.celebrate();
  }
}
