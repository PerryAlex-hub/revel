import bowling from "./pictures/bowling.webp";
import type { StaticImageData } from "next/image";
import type { GameName } from "../games.ts";
import deadAndWounded from "./pictures/dead-and-wounded.webp";
import fourInARow from "./pictures/four-in-a-row.webp";
import guessMyWord from "./pictures/guess-my-word.webp";
import lastCard from "./pictures/last-card.webp";
import liarsDice from "./pictures/liars-dice.webp";
import ludo from "./pictures/ludo.webp";
import penaltyShootout from "./pictures/penalty-shootout.webp";
import policeAndThief from "./pictures/police-and-thief.webp";
import snakesAndLadders from "./pictures/snakes-and-ladders.webp";

export const pictures: Record<GameName, StaticImageData> = {
  ludo,
  "dead-and-wounded": deadAndWounded,
  "four-in-a-row": fourInARow,
  "snakes-and-ladders": snakesAndLadders,
  "liars-dice": liarsDice,
  "last-card": lastCard,
  "guess-my-word": guessMyWord,
  "police-and-thief": policeAndThief,
  bowling,
  "penalty-shootout": penaltyShootout,
};
