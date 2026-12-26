import { createFileRoute, notFound } from "@tanstack/react-router";
import { lazy } from "react";

// Vite drops this import from production builds, so the gallery is never shipped.
const ComponentGalleryPage = import.meta.env.DEV
    ? lazy(async () => ({
          default: (
              await import("@/features/component-gallery/component-gallery-page")
          ).ComponentGalleryPage,
      }))
    : () => null;

const Route = createFileRoute("/admin/component-gallery")({
    beforeLoad: () => {
        if (!import.meta.env.DEV) {
            throw notFound();
        }
    },
    component: ComponentGalleryPage,
});

// eslint-disable-next-line collation/export-matches-filename
export { Route };
