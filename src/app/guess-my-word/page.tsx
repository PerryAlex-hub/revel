import type { Metadata, Viewport } from "next";
import { GuessMyWord } from "../../guess-my-word/screen.tsx";

export const metadata: Metadata = {
  title: "Guess My Word",
  description: "Hide a word and find your rival's, letter by letter, against the computer or a friend online. Free, with no sign-up.",
};

export const viewport: Viewport = { maximumScale: 1 };

export default GuessMyWord;
