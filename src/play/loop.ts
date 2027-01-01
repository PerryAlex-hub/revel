import { effects, knock, liven } from "../audio/sound.ts";
import type { GameName } from "../games.ts";
import type { Link, Sent } from "../online/link.ts";
import type { Table } from "../online/table.ts";
import { loadProfile, type Result, type Reward, reward, saveProfile } from "../profile.ts";
import type { Shout } from "../ui/parts.tsx";
import { matchOver } from "./match.ts";
import { save } from "./save.ts";
import type { Base } from "./seated.ts";

export type View<State> = { state: State; busy: boolean; said: string; reward?: Reward; covered?: boolean; card?: number };

export const wait = (time: number) => new Promise((done) => setTimeout(done, time));
export const secure = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
export const does = (name: string, one: string, many: string) => (name === "You" ? `You ${one}` : `${name} ${many}`);

export abstract class Loop<State extends Base, Action, Event> {
  onChange: (view: View<State>) => void = () => {};
  onShout: (shout: Shout) => void = () => {};
  protected state!: State;
  protected said = "";
  protected busy = false;
  protected covered = false;
  protected link?: Link<Action, Event, State>;
  protected answer?: (action: Action) => void;
  private reward?: Reward;
  private round = 0;
  protected abstract readonly name: GameName;
  protected abstract readonly rules: Pick<Table<State, never, Action, Event>, "act" | "auto">;

  protected abstract arrange(state: State): void;
  protected abstract perform(event: Event, before: State, after: State, live: () => boolean): Promise<void>;
  protected abstract winner(state: State): number | undefined;
  protected abstract earned(state: State, won: boolean): Omit<Result, "won" | "rivals">;
  protected abstract celebrate(state: State): void;
  protected abstract calm(): void;
  protected frame(_over: boolean) {}
  protected ready(_state: State) {}
  protected uncover() {}
  protected tense(_state: State) {
    return false;
  }
  protected choose(state: State): Action {
    return this.rules.auto(state, state.turn, secure);
  }

  start(state: State, link?: Link<Action, Event, State>) {
    this.stop();
    this.link = link;
    [this.state, this.reward, this.said] = [state, undefined, ""];
    this.frame(state.phase === "over");
    this.arrange(state);
    if (state.phase === "over") this.show();
    else void this.run(this.round);
  }

  stop() {
    this.round += 1;
    this.answer = undefined;
    this.busy = true;
    this.calm();
    liven(false);
  }

  act(action: Action) {
    this.answer?.(action);
  }

  protected get mine() {
    return Boolean(this.answer) && !this.busy;
  }

  protected get shared() {
    return this.state.players.filter(({ bot }) => !bot).length > 1;
  }

  protected front({ players, turn }: State) {
    return this.shared ? turn : players.findIndex(({ bot }) => !bot);
  }

  peek() {
    if (!this.covered) return;
    this.covered = false;
    knock(0.4, 0.6);
    this.uncover();
    this.show();
  }

  protected show(more: Partial<View<State>> = {}) {
    this.onChange({ state: this.state, busy: this.busy || !this.answer, said: this.said, reward: this.reward, covered: this.covered, ...more });
  }

  protected speak(player: number, lines: string[]) {
    if (!this.link && this.state.players[player]?.bot) this.onShout({ text: lines[Math.floor(Math.random() * lines.length)], big: false, by: player });
  }

  private ask(): Promise<Action> {
    return new Promise((done) => {
      this.answer = (action) => {
        this.answer = undefined;
        done(action);
      };
      this.show();
    });
  }

  private async run(round: number) {
    const live = () => round === this.round;
    while (live() && this.state.phase !== "over") {
      const before = this.state;
      const player = before.players[before.turn];
      this.busy = player.bot;
      liven(this.tense(before));
      let sent: Sent<Event, State>;
      if (!player.bot) effects.turn();
      this.ready(before);
      if (player.bot) this.show();
      const asked = player.bot ? undefined : this.ask();
      if (this.link) {
        void asked?.then((action) => {
          if (!live()) return;
          this.busy = true;
          this.show();
          this.link!.send(action);
        });
        sent = await this.link.next();
      } else {
        if (!asked) await wait(600);
        const action = asked ? await asked : this.choose(before);
        if (!live()) return;
        sent = this.rules.act(before, before.turn, action, secure);
      }
      if (!live()) return;
      this.answer = undefined;
      this.busy = true;
      this.said = "";
      this.show();
      await this.perform(sent.event, before, sent.state, live);
      if (!live()) return;
      this.state = sent.state;
      if (!this.link) save(this.name, sent.state);
    }
    if (live()) this.finish();
  }

  private finish() {
    const { state } = this;
    const winner = this.winner(state);
    const best = winner === undefined ? undefined : state.players[winner];
    if (state.players.some(({ bot }) => bot)) {
      const won = best?.bot === false;
      const earned = this.earned(state, won);
      const extra = earned.extra + (won && matchOver(state) ? state.target! * 5 : 0);
      const result = reward(loadProfile(), { won, rivals: state.players.length - 1, ...earned, extra });
      saveProfile(result.profile);
      this.reward = result.reward;
    }
    if (best?.bot) effects.lose();
    else if (best) effects.win();
    else effects.stuck();
    if (best && !best.bot) this.celebrate(state);
    this.frame(true);
    this.show();
  }
}
