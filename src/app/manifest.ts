import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Revel: free 3D games",
    short_name: "Revel",
    description: "Free 3D games to play in your browser, alone or with friends.",
    id: "/",
    start_url: "/",
    display: "standalone",
    background_color: "#0b1230",
    theme_color: "#0b1230",
    icons: [192, 512].map((size) => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: "image/png" })),
  };
}
