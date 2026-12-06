import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "My Maintenance Intelligence",
    short_name: "MMI",
    description: "Del mantenimiento a la decisión.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAFAF7",
    theme_color: "#0E2C4F",
    lang: "es-CR",
    icons: [
      {
        src: "/brand/simbolo.png",
        sizes: "670x536",
        type: "image/png",
      },
    ],
  };
}
