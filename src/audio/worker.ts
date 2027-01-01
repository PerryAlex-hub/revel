import { compose } from "./composer.ts";

onmessage = ({ data }: MessageEvent<Parameters<typeof compose>[0]>) => {
  const song = compose(data);
  (postMessage as (message: unknown, transfer: Transferable[]) => void)(song, [...song.base, ...song.lively].map(({ buffer }) => buffer));
};
