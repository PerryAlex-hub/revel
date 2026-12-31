import type { Metadata, Viewport } from "next";
import { DeadAndWounded } from "../../dead-and-wounded/screen.tsx";

export const metadata: Metadata = {
  title: "Dead and Wounded",
  description: "Hide a secret number and crack your rival's first, in 3D. Play the computer or a friend on one screen. Free, with no sign-up.",
};

export const viewport: Viewport = { maximumScale: 1 };

export default DeadAndWounded;
