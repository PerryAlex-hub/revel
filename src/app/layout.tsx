import "@fontsource-variable/gabarito";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { KeepOffline } from "../offline.tsx";

const site = process.env.SITE_URL ?? "https://revel.ifechinwokedi.workers.dev";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Revel: free 3D games", template: "%s | Revel" },
  description: "Free 3D games to play in your browser, alone or with friends. No sign-up.",
  openGraph: { siteName: "Revel", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0b1230" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <KeepOffline />
      </body>
    </html>
  );
}
