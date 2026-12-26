import {
    SongFactory as BaseSongFactory,
    SongSectionFactory,
} from "@beets/common/testing";
import { SongLayerFactory } from "./song-layer-factory";

const SongFactory = BaseSongFactory.params({
    definition: {
        layers: [SongLayerFactory.build()],
        sections: [SongSectionFactory.build()],
    },
    title: "A fresh song",
});

export { SongFactory };
