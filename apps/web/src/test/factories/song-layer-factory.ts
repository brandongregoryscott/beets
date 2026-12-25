import { SongLayerFactory as BaseSongLayerFactory } from "@beets/common/testing";
import { SongEventFactory } from "./song-event-factory";

const SongLayerFactory = BaseSongLayerFactory.params({
    events: [SongEventFactory.build()],
});

export { SongLayerFactory };
