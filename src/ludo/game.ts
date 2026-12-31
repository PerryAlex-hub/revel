import { effects, knock, liven } from "../audio/sound.ts";
import { cloths, finishes, loadProfile, newTally, type Reward, reward, saveProfile, type Tally } from "../profile.ts";
import type { Stage } from "../stage/stage.ts";
import { chooseMove } from "./bot.ts";
import { home } from "./layout.ts";
import { homeCount, legalMoves, type Move, play, roll, type State } from "./rules.ts";
import { Table } from "./table.ts";

export type View = { state: State; moves: Move[]; die?: number; open: number[]; busy: boolean; rolled: number[]; said: string; reward?: Reward };
export type Shout = { text: string; big: boolean; by?: number };

const saved = "ludo";
const wait = (time: number) => new Promise((done) => setTimeout(done, time));

export function savedGame(): State | undefined {
  try {
    const state = JSON.parse(localStorage.getItem(saved) ?? "null");
    return state?.players && state.phase !== "over" ? state : undefined;
  } catch {
    return undefined;
  }
}

export function savedTally(): Tally {
  try {
    return { ...newTally(), ...JSON.parse(localStorage.getItem("ludo-tally") ?? "{}") };
  } catch {
    return newTally();
  }
}

const talk = {
  knockOut: ["Go and rest small!", "Sorry o!", "You left the door open."],
  hit: ["Ah! You saw me.", "I will remember this.", "So it's like that?"],
  six: ["My hand is hot today!", "Six! Did you see that?"],
  home: ["One more inside!", "Safe at last."],
};

function save(state: State, tally: Tally) {
  try {
    if (state.phase === "over") localStorage.removeItem(saved);
    else {
      localStorage.setItem(saved, JSON.stringify(state));
      localStorage.setItem("ludo-tally", JSON.stringify(tally));
    }
  } catch {}
}

function fairRoll(): number {
  const [byte] = crypto.getRandomValues(new Uint8Array(1));
  return byte < 252 ? (byte % 6) + 1 : fairRoll();
}

export class Game {
  onChange: (view: View) => void = () => {};
  onShout: (shout: Shout) => void = () => {};
  private readonly table: Table;
  private tally = newTally();
  private reward?: Reward;
  private state?: State;
  private round = 0;
  private busy = false;
  private die?: number;
  private rolled: number[] = [];
  private said = "";
  private answer?: (move: Move | "roll") => void;

  constructor(stage: Stage) {
    this.table = new Table(stage);
    this.table.dice.onKnock = (strength) => knock(strength);
    stage.onPoint = (ray) => this.table.focus(ray && this.answer ? this.table.pick(ray, this.choices()) : undefined);
    stage.onTap = (ray) => {
      if (!this.state || !this.answer) return;
      if (this.state.phase === "roll") {
        if (this.table.tapsTray(ray)) this.answer("roll");
        return;
      }
      const move = this.table.pick(ray, this.choices());
      if (move) this.answer(move);
    };
  }

  dress() {
    const { cloth, finish } = loadProfile();
    this.table.dress(cloths.find(({ id }) => id === cloth) ?? cloths[0], finishes.find(({ id }) => id === finish) ?? finishes[0]);
  }

  start(state: State, tally = newTally()) {
    this.stop();
    this.tally = tally;
    this.reward = undefined;
    this.state = state;
    this.rolled = state.dice;
    this.said = "";
    this.table.frameBoard(false);
    this.table.show(state);
    void this.run(this.round);
  }

  preview(state: State) {
    this.table.frameBoard(true);
    this.table.show(state);
  }

  stop() {
    this.round += 1;
    this.answer = undefined;
    this.busy = false;
    this.table.calmDown();
    liven(false);
  }

  roll() {
    if (this.state?.phase === "roll") this.answer?.("roll");
  }

  pickDie(die: number) {
    if (!this.state || !this.open.includes(die)) return;
    this.die = die;
    effects.tap();
    this.show();
  }

  move(move: Move) {
    this.answer?.(move);
  }

  private get open(): number[] {
    return [...new Set(legalMoves(this.state!).map(({ die }) => die))];
  }

  private choices(): Move[] {
    const moves = legalMoves(this.state!);
    return this.die === undefined ? moves : moves.filter(({ die }) => die === this.die);
  }

  private show() {
    const state = this.state!;
    const human = !state.players[state.turn].bot;
    const shown = human && !this.busy ? this.choices() : [];
    const moves = this.answer ? shown : [];
    this.table.highlight(shown);
    this.onChange({ state, moves, die: this.die, open: this.open, busy: this.busy || !this.answer, rolled: this.rolled, said: this.said, reward: this.reward });
  }

  private get solo() {
    return this.state!.players.some(({ bot }) => bot);
  }

  private speak(player: number, kind: keyof typeof talk) {
    if (!this.state!.players[player].bot) return;
    this.onShout({ text: talk[kind][Math.floor(Math.random() * talk[kind].length)], big: false, by: player });
  }

  private rolledWell(turn: number) {
    effects.six();
    if (!this.state!.players[turn].bot) this.tally.doubles += 1;
    this.onShout({ text: this.state!.rules.dice === 2 ? "Double six!" : "Six!", big: true });
    this.speak(turn, "six");
  }

  private landed(move: Move, turn: number) {
    const mine = !this.state!.players[turn].bot;
    if (move.captures.length > 0) {
      const hit = this.state!.players.findIndex(({ colours }) => colours.includes(move.captures[0].colour));
      if (mine) this.tally.knockOuts += move.captures.length;
      else if (!this.state!.players[hit].bot) this.tally.lost += move.captures.length;
      this.onShout({ text: "Knock-out!", big: true });
      if (mine) this.speak(hit, "hit");
      else this.speak(turn, "knockOut");
    }
    if (move.land === home) {
      if (mine) this.tally.home += 1;
      effects.home();
      this.table.cheer(move.colour, 1);
      if (move.captures.length === 0) this.onShout({ text: "Home!", big: true });
      if (move.captures.length === 0) this.speak(turn, "home");
    }
  }

  private finish() {
    const winner = this.state!.players[this.state!.turn];
    if (this.solo) {
      const result = reward(loadProfile(), this.tally, !winner.bot, this.state!.players.length - 1);
      saveProfile(result.profile);
      this.reward = result.reward;
    }
    if (winner.bot) effects.lose();
    else {
      effects.win();
      void this.table.celebrate(winner.colours[0]);
    }
  }

  private ask(): Promise<Move | "roll"> {
    return new Promise((done) => {
      this.answer = (value) => {
        this.answer = undefined;
        done(value);
      };
      this.show();
    });
  }

  private async run(round: number) {
    const live = () => round === this.round;
    while (live() && this.state!.phase !== "over") {
      const state = this.state!;
      const player = state.players[state.turn];
      liven(state.players.some((one) => homeCount(state, one) >= one.colours.length * 3));
      this.busy = false;
      if (state.phase === "roll") {
        if (player.bot) {
          this.show();
          await wait(420);
        } else {
            effects.turn();
            await this.ask();
          }
        if (!live()) return;
        const dice = Array.from({ length: state.rules.dice }, fairRoll);
        this.busy = true;
        this.said = "";
        this.show();
        await this.table.dice.roll(dice);
        if (!live()) return;
        const next = roll(state, dice);
        if (dice.every((value) => value === 6) && next.sixes > 0) this.rolledWell(state.turn);
        this.rolled = dice;
        if (next.phase === "roll") {
          this.said = next.sixes === 0 && dice.every((value) => value === 6) ? `Three in a row! ${player.name === "You" ? "You lose" : `${player.name} loses`} the turn.` : `${player.name} can't move.`;
          effects.stuck();
          this.show();
          await wait(player.bot ? 650 : 950);
          if (!live()) return;
        }
        this.state = next;
        this.die = undefined;
      } else {
        const moves = legalMoves(state);
        if (this.die === undefined || !this.open.includes(this.die)) this.die = this.open[0];
        const same = moves.every((move) => move.colour === moves[0].colour && move.from === moves[0].from && state.dice[move.die] === state.dice[moves[0].die]);
        let move: Move;
        if (player.bot || same) {
          this.show();
          await wait(player.bot ? 260 : 800);
          move = player.bot ? chooseMove(state) : moves[0];
        } else move = (await this.ask()) as Move;
        if (!live()) return;
        const next = play(state, move);
        this.busy = true;
        this.die = undefined;
        this.said = move.captures.length > 0 ? `${player.name} sent a seed back home!` : "";
        this.show();
        await this.table.move(move, next, (kind, step) => {
          if (live()) effects[kind](step);
        });
        if (!live()) return;
        this.landed(move, state.turn);
        this.state = next;
      }
      save(this.state!, this.tally);
    }
    if (!live()) return;
    this.finish();
    this.show();
  }
}
