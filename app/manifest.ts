import type { MetadataRoute } from "next";

/** Lets a phone keep LearnSikhi on its home screen and open it as an app, on plain white. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LearnSikhi", short_name: "LearnSikhi", description: "Sikh history, Gurbani words, Gurmukhi and research, in plain language.",
    id: "/", start_url: "/", scope: "/", display: "standalone", background_color: "#ffffff", theme_color: "#ffffff",
    icons: [{ src: "/app-icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/app-icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
