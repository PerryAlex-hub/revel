import type { Metadata, Viewport } from "next";
import { Ludo } from "../../ludo/screen.tsx";

export const metadata: Metadata = {
  title: "Ludo",
  description: "Play Ludo in 3D against the computer, or with up to four friends on one screen. Free, with no sign-up.",
};

export const viewport: Viewport = { maximumScale: 1 };

export default Ludo;
