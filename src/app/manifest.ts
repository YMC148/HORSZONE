import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Hors Zone — RDV & chantiers EnR",
    short_name: "Hors Zone",
    description: "La bourse des RDV et des chantiers hors zone entre pros vérifiés.",
    start_url: "/rdv",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#111215",
    theme_color: "#111215",
    lang: "fr",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
