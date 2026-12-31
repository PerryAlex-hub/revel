import type { Metadata, Viewport } from "next";
import { PoliceAndThief } from "../../police-and-thief/screen.tsx";

export const metadata: Metadata = {
  title: "Police and Thief",
  description: "Sneak through a 3D town at night, or hunt the thief, against the computer or a friend online. Free, with no sign-up.",
};

export const viewport: Viewport = { maximumScale: 1 };

export default PoliceAndThief;
