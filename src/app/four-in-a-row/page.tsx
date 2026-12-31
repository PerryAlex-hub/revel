import type { Metadata, Viewport } from "next";
import { FourInARow } from "../../four-in-a-row/screen.tsx";

export const metadata: Metadata = {
  title: "Four in a row",
  description: "Play Four in a row in 3D against the computer, or with a friend online. Free, with no sign-up.",
};

export const viewport: Viewport = { maximumScale: 1 };

export default FourInARow;
