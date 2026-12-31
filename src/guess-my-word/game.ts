import { effects } from "../audio/sound.ts";
import { does, Loop, wait } from "../play/loop.ts";
import { looks } from "../profile.ts";
import type { Stage } from "../stage/stage.ts";
import { type Action, type Event, table as rules } from "./online.ts";
import { gap, type State } from "./rules.ts";
import { type Held, Table } from "./table.ts";

const talk = { hit: ["I can read your mind.", "Got one!", "It's becoming clear."], miss: ["Hmm.", "Not that one?", "Tricky word."], hurt: ["Hey! How did you know?", "Lucky guess."] };
const left = (seen: string) => [...seen].filter((letter) => letter === gap).length;

export class Game extends Loop<State, Action, Event> {
  protected readonly name = "guess-my-word";
  protected readonly rules = rules;
  private readonly table: Table;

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
    this.table.show({ letters: "", seen: state.seen[1], own: false }, { letters: state.words[0], seen: state.seen[0], own: true });
  }

  private lay(state: State, typed = "") {
    const front = this.front(state);
    const over = state.phase === "over";
    const held = (who: number, own: boolean): Held => ({ letters: state.phase === "hide" && who === state.turn ? typed : state.words[who], seen: state.seen[who], own });
    this.table.show(held(1 - front, over), held(front, over || !this.shared || state.phase === "hide"));
  }

  type(word: string) {
    if (this.mine && this.state.phase === "hide") this.lay(this.state, word);
  }

  protected arrange(state: State) {
    this.lay(state);
  }

  protected ready(state: State) {
    this.lay(state);
    if (!state.players[state.turn].bot) this.said = "";
  }

  protected calm() {
    this.table.scenery.calmDown();
  }

  protected tense({ seen, phase }: State) {
    return phase === "guess" && seen.some((word) => left(word) < 3);
  }

  protected async perform(event: Event, before: State, after: State, live: () => boolean) {
    const nameOf = (i: number) => before.players[i].name;
    const { by } = event;
    if (event.kind === "hide") {
      this.said = does(nameOf(by), "have hidden a word", "has hidden a word");
      effects.bid();
      this.lay(after);
      this.show();
      await wait(500);
      return;
    }
    const { letter, at } = event;
    const rack = by === this.front(before) ? 0 : 1;
    this.said = `${does(nameOf(by), "say", "says")} ${letter}`;
    this.show();
    await wait(before.players[by].bot ? 650 : 150);
    if (!live()) return;
    if (at.length === 0) {
      this.said = `No ${letter} in ${nameOf(1 - by) === "You" ? "your" : `${nameOf(1 - by)}'s`} word`;
      effects.wounded();
      this.speak(by, talk.miss);
      this.show();
      await this.table.miss(rack);
      await wait(700);
      return;
    }
    this.said = at.length === 1 ? `Yes! ${letter} is there` : `Yes! ${letter} is there ${at.length === 2 ? "twice" : `${at.length} times`}`;
    this.show();
    await this.table.reveal(rack, at, letter, () => live() && effects.flip());
    if (!live()) return;
    this.speak(by, talk.hit);
    this.speak(1 - by, talk.hurt);
    if (after.phase === "over") {
      this.onShout({ text: after.words[1 - by], big: true });
      effects.six();
      await wait(1300);
      if (live()) this.lay(after);
    } else await wait(250);
  }

  protected winner = ({ phase, turn }: State) => (phase === "over" ? turn : undefined);

  protected earned({ turn, tried, words, length, level }: State, won: boolean) {
    const wrong = [...tried[1 - turn]].filter((letter) => !words[1 - turn].includes(letter)).length;
    return { extra: won ? (length - 4) * 6 + (this.link ? 8 : { easy: 0, normal: 8, sharp: 24 }[level]) : 0, badges: won && wrong <= 2 ? ["speller"] : [] };
  }

  protected celebrate() {
    this.table.celebrate();
  }
}
