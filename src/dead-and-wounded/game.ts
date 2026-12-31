import { effects, knock, liven } from "../audio/sound.ts";
import { loadProfile, looks, type Reward, reward, saveProfile } from "../profile.ts";
import type { Stage } from "../stage/stage.ts";
import { chooseGuess } from "./bot.ts";
import { type Guess, guess, isCode, keepSecret, randomCode, type State } from "./rules.ts";
import { type Dial, Safe } from "./safe.ts";
import { save } from "./save.ts";

export type View = { state: State; entry: Dial[]; busy: boolean; said: string; reward?: Reward };
export type Shout = { text: string; big: boolean; by?: number };

const wait = (time: number) => new Promise((done) => setTimeout(done, time));
const talk = {
  close: ["I can smell your number.", "Nearly there!", "Hide well o!"],
  hurt: ["Ah! Who told you?", "Easy, easy!", "You're too close!"],
  miss: ["Not even one!", "Try again, my friend."],
};

export const secure = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export class Game {
  onChange: (view: View) => void = () => {};
  onShout: (shout: Shout) => void = () => {};
  private readonly safe: Safe;
  private readonly lettered: Promise<void>;
  private state?: State;
  private round = 0;
  private entry: Dial[] = [];
  private busy = true;
  private said = "";
  private reward?: Reward;
  private answer?: (code: number[]) => void;
  private clicked = 0;

  constructor(stage: Stage) {
    this.safe = new Safe(stage);
    this.lettered = this.safe.letter();
    this.safe.onClick = () => {
      if (performance.now() - this.clicked < 28) return;
      this.clicked = performance.now();
      knock(0.16, 2.2);
    };
    stage.onTap = (ray) => {
      const wheel = this.safe.pick(ray);
      if (wheel !== undefined) this.nudge(wheel);
    };
  }

  dress() {
    const { cloth, finish } = looks();
    this.safe.dress(cloth, finish);
  }

  start(state: State) {
    this.stop();
    [this.state, this.reward, this.said] = [state, undefined, ""];
    this.safe.frameBox(false);
    this.safe.setLength(state.length);
    void this.safe.light(undefined);
    this.write();
    void this.run(this.round);
  }

  preview(state: State, digits: number[]) {
    this.state = state;
    this.safe.frameBox(true);
    this.safe.setLength(state.length);
    this.safe.label("Crack the number");
    void this.safe.light({ dead: 2, wounded: 1 });
    this.write();
    void this.safe.dial(digits);
  }

  stop() {
    this.round += 1;
    this.answer = undefined;
    this.busy = true;
    this.safe.scenery.calmDown();
    liven(false);
  }

  press(digit: number) {
    const hole = this.entry.indexOf(undefined);
    if (!this.answer || hole === -1 || this.entry.includes(digit)) return;
    this.enter(this.entry.with(hole, digit));
  }

  rub() {
    const last = this.entry.findLastIndex((digit) => digit !== undefined);
    if (this.answer && last !== -1) this.enter(this.entry.with(last, undefined));
  }

  fill() {
    if (this.answer) this.enter(randomCode(this.state!.length, secure));
  }

  submit() {
    const code = this.entry.filter((digit) => digit !== undefined);
    if (isCode(code, this.state?.length ?? 0)) this.answer?.(code);
  }

  private nudge(wheel: number) {
    if (!this.answer) return;
    let digit = this.entry[wheel] ?? -1;
    do digit = (digit + 1) % 10;
    while (this.entry.some((other, i) => i !== wheel && other === digit));
    this.enter(this.entry.with(wheel, digit));
  }

  private enter(entry: Dial[]) {
    this.entry = entry;
    void this.safe.dial(entry);
    this.show();
  }

  private write() {
    const { players, length, phase } = this.state!;
    const solo = players.some(({ bot }) => bot);
    players.forEach(({ name, guesses }, i) => {
      const mine = players[1 - i].secret;
      const note = solo && i === 1 && phase !== "secret" && mine.length > 0 ? `Your number: ${mine.join("")}` : undefined;
      this.safe.write(i, { title: name, guesses, length, note });
    });
  }

  private show() {
    this.onChange({ state: this.state!, entry: this.entry, busy: this.busy, said: this.said, reward: this.reward });
  }

  private ask(): Promise<number[]> {
    return new Promise((done) => {
      this.answer = (code) => {
        this.answer = undefined;
        done(code);
      };
      this.show();
    });
  }

  private clear() {
    this.entry = Array(this.state!.length).fill(undefined);
    return this.safe.dial(this.entry);
  }

  private speak(player: number, kind: keyof typeof talk) {
    if (this.state!.players[player].bot) this.onShout({ text: talk[kind][Math.floor(Math.random() * talk[kind].length)], big: false, by: player });
  }

  private async think(state: State, live: () => boolean): Promise<number[]> {
    const { guesses, bot } = state.players[state.turn];
    await wait(500);
    const code = chooseGuess(guesses, state.length, bot!, secure);
    for (const i of code.keys()) {
      if (!live()) return code;
      this.entry = this.entry.with(i, code[i]);
      await this.safe.dial(this.entry);
      await wait(90);
    }
    await wait(260);
    return code;
  }

  private judge({ dead, wounded }: Guess, turn: number) {
    const { length } = this.state!;
    if (dead === length) return;
    if (dead === length - 1) this.onShout({ text: "So close!", big: true });
    if (dead + wounded === 0) this.speak(1 - turn, "miss");
    else if (dead + wounded >= length - 1) {
      this.speak(turn, "close");
      this.speak(1 - turn, "hurt");
    }
  }

  private async run(round: number) {
    const live = () => round === this.round;
    await this.lettered;
    if (!live()) return;
    this.write();
    while (live() && this.state!.phase !== "over") {
      const state = this.state!;
      const player = state.players[state.turn];
      const other = state.players[1 - state.turn];
      const secret = state.phase === "secret";
      const whose = secret ? player.name : other.name;
      this.safe.label(whose === "You" ? "Your number" : `${whose}'s number`);
      this.busy = Boolean(player.bot);
      await this.safe.light(undefined);
      void this.clear();
      this.show();
      if (!player.bot) effects.turn();
      const code = player.bot ? await this.think(state, live) : await this.ask();
      if (!live()) return;
      this.busy = true;
      if (secret) {
        effects.enter();
        this.state = keepSecret(state, code);
        this.said = "Locked in";
        this.entry = Array(state.length).fill(undefined);
        this.show();
        await this.safe.dial(this.entry, 1);
        this.write();
      } else {
        this.said = "";
        this.show();
        const next = guess(state, code);
        const made = next.players[state.turn].guesses.at(-1)!;
        await wait(240);
        if (!live()) return;
        await this.safe.light(made, (kind) => live() && effects[kind]());
        if (!live()) return;
        if (made.dead + made.wounded === 0) effects.stuck();
        this.state = next;
        this.write();
        this.judge(made, state.turn);
        const count = made.dead + made.wounded === 0 ? "none of those digits" : `${made.dead} dead, ${made.wounded} wounded`;
        this.said = `${code.join("")}: ${count}`;
        liven(next.players.some(({ guesses }) => guesses.some(({ dead }) => dead === state.length - 1)));
        if (next.phase !== "over") this.show();
        await wait(next.phase === "over" ? 500 : 2000);
      }
      if (!live()) return;
      save(this.state!);
    }
    if (live()) this.finish();
  }

  private finish() {
    const { players, turn, length } = this.state!;
    const winner = players[turn];
    const rival = players.find(({ bot }) => bot);
    if (rival) {
      const [won, tries] = [!winner.bot, winner.guesses.length];
      const badges = won && length === 4 ? [...(tries <= 5 ? ["breaker"] : []), ...(rival.bot === "sharp" ? ["mind"] : [])] : [];
      const extra = won ? Math.max(0, 9 - tries) * 3 + { easy: 0, normal: 8, sharp: 16 }[rival.bot!] : 0;
      const earned = reward(loadProfile(), { won, rivals: 1, extra, badges });
      saveProfile(earned.profile);
      this.reward = earned.reward;
    }
    this.safe.frameBox(true);
    if (winner.bot) effects.lose();
    else {
      effects.win();
      this.safe.crack();
    }
    this.show();
  }
}
