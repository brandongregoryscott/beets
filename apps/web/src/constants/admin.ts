import { Sitemap } from "@/sitemap";

const ADMIN_SECTIONS = [
    {
        description:
            "Open, arrange and edit saved songs, or import a generated song.",
        title: "Songs",
        to: Sitemap.Songs,
    },
    {
        description:
            "Create stations and arrange the playlists your listeners hear.",
        title: "Stations & playlists",
        to: Sitemap.Stations,
    },
    {
        description:
            "Audition samples, review their metadata and make corrections.",
        title: "Samples",
        to: Sitemap.Samples,
    },
    ...(import.meta.env.DEV
        ? [
              {
                  description:
                      "Explore typography, controls and feedback in the component gallery.",
                  title: "Components",
                  to: Sitemap.ComponentGallery,
              },
          ]
        : []),
] as const;

// eslint-disable-next-line collation/export-matches-filename
export { ADMIN_SECTIONS };
