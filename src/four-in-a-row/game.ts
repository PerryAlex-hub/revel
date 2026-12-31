import { effects, knock } from "../audio/sound.ts";
import { Loop, secure } from "../play/loop.ts";
import { looks } from "../profile.ts";
import type { Stage } from "../stage/stage.ts";
import { chooseColumn } from "./bot.ts";
import { type Action, type Event, table as rules } from "./online.ts";
import { empty, landing, lines, type State, winner } from "./rules.ts";
import { Table } from "./table.ts";

const talk = { block: ["Not so fast!", "I saw that one.", "Try somewhere else."], win: ["Four! Thank you.", "Did you not see it?"] };

const threats = (cells: number[], owner: number) => lines.filter((line) => line.filter((at) => cells[at] === owner).length === 3 && line.some((at) => cells[at] === empty)).length;

export class Game extends Loop<State, Action, Event> {
  protected readonly name = "four-in-a-row";
  protected readonly rules = rules;
  private readonly table: Table;

  constructor(stage: Stage) {
    super();
    this.table = new Table(stage);
    const column = (ray?: Parameters<Stage["onTap"]>[0]) => {
      const at = ray && this.mine ? this.table.pick(ray) : undefined;
      return at !== undefined && landing(this.state.cells, at) !== undefined ? at : undefined;
    };
    stage.onPoint = (ray) => this.table.aim(column(ray), this.state?.turn);
    stage.onTap = (ray) => {
      const at = column(ray);
      if (at !== undefined) this.act({ kind: "drop", column: at });
    };
  }

  dress() {
    const { cloth, finish } = looks();
    this.table.dress(cloth, finish);
  }

  preview(state: State) {
    this.state = state;
    this.table.show(state.cells);
  }

  protected arrange(state: State) {
    this.table.show(state.cells, state.line);
  }

  protected calm() {
    this.table.scenery.calmDown();
  }

  protected choose(state: State): Action {
    return { kind: "drop", column: chooseColumn(state, state.level, secure) };
  }

  protected tense({ cells }: State) {
    return threats(cells, 0) + threats(cells, 1) > 1;
  }

  protected async perform({ by, cell }: Event, before: State, after: State, live: () => boolean) {
    await this.table.drop(cell, by, (strength) => live() && knock(strength, 0.6));
    if (!live()) return;
    if (after.line.length > 0) {
      effects.six();
      this.onShout({ text: "Four!", big: true });
      this.speak(by, talk.win);
      await this.table.cheer(after.line);
    } else if (threats(before.cells, 1 - by) > threats(after.cells, 1 - by)) this.speak(by, talk.block);
  }

  protected winner = winner;

  protected earned({ cells, level }: State, won: boolean) {
    const discs = cells.filter((owner) => owner !== empty).length;
    if (!won) return { extra: 0, badges: [] };
    return { extra: (this.link ? 8 : { easy: 0, normal: 8, sharp: 24 }[level]) + Math.max(0, 24 - discs), badges: !this.link && level === "sharp" ? ["line"] : [] };
  }

  protected celebrate() {
    this.table.celebrate();
  }
}
