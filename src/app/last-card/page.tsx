import type { Metadata, Viewport } from "next";
import { LastCard } from "../../last-card/screen.tsx";

export const metadata: Metadata = {
  title: "Last Card",
  description: "Play Last Card, a 3D card game of shapes and numbers, against the computer or with two to four friends online. Free, with no sign-up.",
};

export const viewport: Viewport = { maximumScale: 1 };

export default LastCard;
