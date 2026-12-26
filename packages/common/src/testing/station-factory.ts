import { Factory } from "fishery";
import type { Station } from "../types/station.js";

const StationFactory = Factory.define<Station>(() => ({
    epochMs: 1_700_000_000_000,
    id: "station00000001",
    name: "Test",
    playlistId: "playlist0000001",
    slug: "test",
}));

export { StationFactory };
