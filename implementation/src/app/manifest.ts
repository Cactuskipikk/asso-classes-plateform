import type { MetadataRoute } from "next";

/** Makes the site installable on a phone's home screen (051, Q2). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "École Mustafa",
    short_name: "Mustafa",
    description: "Cours, présences et suivi des élèves de l'École Mustafa.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1d4ed8",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
