import {
    PlaylistFactory,
    SampleMetadataFactory,
    SongFactory,
    StationFactory,
} from "@beets/common/testing";
import { Factory } from "fishery";
import type { ContentBundle } from "../../content/bundle.ts";

const ContentBundleFactory = Factory.define<ContentBundle>(() => {
    const song = SongFactory.build();
    const playlist = PlaylistFactory.build({ songIds: [song.id, song.id] });

    return {
        playlists: [playlist],
        samples: [
            {
                audio: "audio/sample000000001.mp3",
                filename: "kick.mp3",
                id: "sample000000001",
                metadata: SampleMetadataFactory.build(),
                name: "kick",
            },
        ],
        schemaVersion: 1,
        songs: [song],
        stations: [StationFactory.build()],
    };
});

export { ContentBundleFactory };
