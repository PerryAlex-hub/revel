import type { Metadata, Viewport } from "next";
import { SnakesAndLadders } from "../../snakes-and-ladders/screen.tsx";

export const metadata: Metadata = {
  title: "Snakes and ladders",
  description: "Play Snakes and ladders in 3D against the computer, or with two to four friends online. Free, with no sign-up.",
};

export const viewport: Viewport = { maximumScale: 1 };

export default SnakesAndLadders;
