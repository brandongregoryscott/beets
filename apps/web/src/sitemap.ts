import type { FileRouteTypes } from "./generated/route-tree";

// Route paths accepted by TanStack Router's `to` prop, without trailing slashes.
type Route = FileRouteTypes["to"];

const Sitemap = {
    Admin: "/admin",
    ComponentGallery: "/admin/component-gallery",
    Home: "/",
    NewSong: "/admin/songs/new",
    Samples: "/admin/samples",
    SongDetail: "/admin/songs/$songId",
    Songs: "/admin/songs",
    Station: "/station/$stationId",
    Stations: "/admin/stations",
    Track: "/track/$trackId",
} as const satisfies Record<string, Route>;

export { Sitemap };
