import { compose } from "./composer.ts";

const song = compose();
(postMessage as (message: unknown, transfer: Transferable[]) => void)(song, [...song.base, ...song.lively].map(({ buffer }) => buffer));
