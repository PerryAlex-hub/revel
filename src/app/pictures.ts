import type { StaticImageData } from "next/image";
import type { GameName } from "../games.ts";
import deadAndWounded from "./pictures/dead-and-wounded.webp";
import fourInARow from "./pictures/four-in-a-row.webp";
import liarsDice from "./pictures/liars-dice.webp";
import ludo from "./pictures/ludo.webp";
import snakesAndLadders from "./pictures/snakes-and-ladders.webp";

export const pictures: Record<GameName, StaticImageData> = {
  ludo,
  "dead-and-wounded": deadAndWounded,
  "four-in-a-row": fourInARow,
  "snakes-and-ladders": snakesAndLadders,
  "liars-dice": liarsDice,
};
