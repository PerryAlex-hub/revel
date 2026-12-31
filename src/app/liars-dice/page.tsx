import type { Metadata, Viewport } from "next";
import { LiarsDice } from "../../liars-dice/screen.tsx";

export const metadata: Metadata = {
  title: "Liar's dice",
  description: "Bluff your way through a 3D game of dice against the computer, or with two to four friends online. Free, with no sign-up.",
};

export const viewport: Viewport = { maximumScale: 1 };

export default LiarsDice;
