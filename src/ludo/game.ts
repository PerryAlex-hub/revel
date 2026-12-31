import type { Stage } from "../stage/stage.ts";
import { knock } from "../ui/sound.ts";
import { chooseMove } from "./bot.ts";
import { legalMoves, type Move, play, roll, type State } from "./rules.ts";
import { Table } from "./table.ts";

export type View = { state: State; moves: Move[]; die?: number; busy: boolean; rolled: number[]; said: string };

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

function save(state: State) {
  try {
    if (state.phase === "over") localStorage.removeItem(saved);
    else localStorage.setItem(saved, JSON.stringify(state));
  } catch {}
}

function fairRoll(): number {
  const [byte] = crypto.getRandomValues(new Uint8Array(1));
  return byte < 252 ? (byte % 6) + 1 : fairRoll();
}

export class Game {
  onChange: (view: View) => void = () => {};
  private readonly table: Table;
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

  start(state: State) {
    this.stop();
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
  }

  roll() {
    if (this.state?.phase === "roll") this.answer?.("roll");
  }

  pickDie(die: number) {
    if (!this.state || this.state.used[die]) return;
    this.die = die;
    this.show();
  }

  move(move: Move) {
    this.answer?.(move);
  }

  private choices(): Move[] {
    const moves = legalMoves(this.state!);
    return this.die === undefined ? moves : moves.filter(({ die }) => die === this.die);
  }

  private show() {
    const state = this.state!;
    const human = !state.players[state.turn].bot;
    const moves = human && !this.busy && this.answer ? this.choices() : [];
    this.table.highlight(moves);
    this.onChange({ state, moves, die: this.die, busy: this.busy || !this.answer, rolled: this.rolled, said: this.said });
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
      this.busy = false;
      if (state.phase === "roll") {
        if (player.bot) {
          this.show();
          await wait(420);
        } else await this.ask();
        if (!live()) return;
        const dice = Array.from({ length: state.rules.dice }, fairRoll);
        this.busy = true;
        this.said = "";
        this.show();
        await this.table.dice.roll(dice);
        if (!live()) return;
        const next = roll(state, dice);
        this.rolled = dice;
        if (next.phase === "roll") {
          this.said = next.sixes === 0 && dice.every((value) => value === 6) ? `Three in a row. ${player.name} loses the turn.` : `${player.name} can't move.`;
          this.show();
          await wait(player.bot ? 650 : 950);
          if (!live()) return;
        }
        this.state = next;
        this.die = undefined;
      } else {
        const moves = legalMoves(state);
        const open = [...new Set(moves.map(({ die }) => die))];
        if (this.die === undefined || !open.includes(this.die)) this.die = open[0];
        const same = moves.every((move) => move.colour === moves[0].colour && move.from === moves[0].from && state.dice[move.die] === state.dice[moves[0].die]);
        let move: Move;
        if (player.bot || same) {
          this.show();
          await wait(player.bot ? 260 : 200);
          move = player.bot ? chooseMove(state) : moves[0];
        } else move = (await this.ask()) as Move;
        if (!live()) return;
        const next = play(state, move);
        this.busy = true;
        this.die = undefined;
        this.said = move.captures.length > 0 ? `${player.name} sent a seed back home!` : "";
        this.show();
        await this.table.move(move, next, (strength) => knock(strength * 0.6, 0.55));
        if (!live()) return;
        this.state = next;
      }
      save(this.state!);
    }
    if (live()) this.show();
  }
}
