import type { GameName } from "../games.ts";
import { compose } from "./composer.ts";

onmessage = ({ data }: MessageEvent<GameName>) => {
  const song = compose(data);
  (postMessage as (message: unknown, transfer: Transferable[]) => void)(song, [...song.base, ...song.lively].map(({ buffer }) => buffer));
};
