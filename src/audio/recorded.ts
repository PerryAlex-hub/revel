import type { GameName } from "../games.ts";

const recorded = {
  "penalty-shootout": {
    base: new URL("../penalty-shootout/assets/music/song.mp3", import.meta.url),
    lively: new URL("../penalty-shootout/assets/music/song-lively.mp3", import.meta.url),
    bars: 32,
    livelyBars: 8,
    tempo: 104,
    loud: 0.8,
  },
};

export type Recorded = keyof typeof recorded;
export const isRecorded = (name: GameName): name is Recorded => name in recorded;
export const recordingOf = (name: Recorded) => recorded[name];
