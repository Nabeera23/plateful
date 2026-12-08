import type { MetadataRoute } from "next";

/** Lets phones install Plateful to the home screen like an app (PWA). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Plateful",
    short_name: "Plateful",
    description: "Homemade meal subscriptions from local home chefs.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#FAF9F4",
    theme_color: "#344E41",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
