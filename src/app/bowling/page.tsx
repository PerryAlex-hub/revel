import type { Metadata, Viewport } from "next";
import { Bowling } from "../../bowling/screen.tsx";

export const metadata: Metadata = {
  title: "Bowling",
  description: "Bowl in 3D in your browser, against the computer or with two to four friends online. Free, with no sign-up.",
};

export const viewport: Viewport = { maximumScale: 1 };

export default Bowling;
