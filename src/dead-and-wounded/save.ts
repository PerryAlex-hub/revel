import * as shared from "../play/save.ts";
import type { State } from "./rules.ts";

export const savedGame = () => shared.savedGame<State>("dead-and-wounded");
export const save = (state: State) => shared.save("dead-and-wounded", state);
