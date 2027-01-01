import type { Metadata, Viewport } from "next";
import { PenaltyShootout } from "../../penalty-shootout/screen.tsx";

export const metadata: Metadata = {
  title: "Penalty shootout",
  description: "Take penalties and save them in 3D in your browser, against the computer or a friend online. Free, with no sign-up.",
};

export const viewport: Viewport = { maximumScale: 1 };

export default PenaltyShootout;
