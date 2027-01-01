import { blow, type Clip, loadClips, play, surround } from "../audio/sound.ts";
import type { Sound } from "./table.ts";

const files = {
  kick: new URL("./assets/sounds/kick.mp3", import.meta.url),
  catch: new URL("./assets/sounds/catch.mp3", import.meta.url),
  parry: new URL("./assets/sounds/parry.mp3", import.meta.url),
  post: new URL("./assets/sounds/post.mp3", import.meta.url),
  net: new URL("./assets/sounds/net.mp3", import.meta.url),
  bounce: new URL("./assets/sounds/bounce.mp3", import.meta.url),
  land: new URL("./assets/sounds/land.mp3", import.meta.url),
  step: new URL("./assets/sounds/step.mp3", import.meta.url),
  crowd: new URL("./assets/sounds/crowd.mp3", import.meta.url),
  goal: new URL("./assets/sounds/goal.mp3", import.meta.url),
  miss: new URL("./assets/sounds/miss.mp3", import.meta.url),
};
export type Clips = Partial<Record<keyof typeof files, Clip>>;
export const loadSounds = (): Promise<Clips> => loadClips(files);

const quietly = 0.16;

export class Crowd {
  private readonly clips: Clips;
  private hum?: ReturnType<typeof surround>;

  constructor(clips: Clips) {
    this.clips = clips;
  }

  arrive() {
    this.hum ??= surround(this.clips.crowd, [0.25, 9.65], quietly);
  }

  leave() {
    this.hum?.stop();
    this.hum = undefined;
  }

  whistle(times = 1) {
    for (let i = 0; i < times; i++) blow(i === times - 1 ? 0.55 : 0.22, i * 0.3);
  }

  expect() {
    this.hum?.swell(quietly * 2.1, 0.7);
  }

  hear(sound: Sound, strength: number) {
    const { clips, hum } = this;
    if (sound === "step") play(clips.step, { loud: strength * 0.6, pitch: 0.95 });
    else if (sound === "kick") {
      play(clips.kick, { loud: 0.55 + strength * 0.6, pitch: 0.9 + strength * 0.14 });
      hum?.swell(quietly * 0.7, 0.1);
    } else if (sound === "bounce") play(clips.bounce, { loud: strength });
    else if (sound === "land") play(clips.land, { loud: strength });
    else {
      hum?.swell(quietly, 1.6);
      if (sound === "goal") {
        play(clips.net, { loud: 0.9 });
        play(clips.goal, { loud: 0.85, wait: 0.07, pitch: 1 });
      } else {
        if (sound === "caught") play(clips.catch, { loud: 1 });
        else if (sound === "parried") play(clips.parry, { loud: 1, pitch: 0.95 + strength * 0.1 });
        else if (sound === "post") play(clips.post, { loud: 0.95 });
        play(clips.miss, { loud: sound === "wide" ? 0.75 : 0.6, wait: sound === "wide" ? 0 : 0.12 });
      }
    }
  }
}
