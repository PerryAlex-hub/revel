import "@fontsource-variable/gabarito";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(host ? `https://${host}` : "http://localhost:3000"),
  title: { default: "Revel: free 3D games", template: "%s | Revel" },
  description: "Free 3D games to play in your browser, alone or with friends. No sign-up.",
  openGraph: { siteName: "Revel", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0b1230" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
