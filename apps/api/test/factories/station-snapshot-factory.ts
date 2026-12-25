import {
    SongFactory,
    StationSnapshotFactory as BaseStationSnapshotFactory,
} from "@beets/common/testing";

const StationSnapshotFactory = BaseStationSnapshotFactory.params({
    songs: [
        SongFactory.build({
            definition: { bpm: 60, layers: [], lengthBeats: 4 },
            title: "First",
        }),
        SongFactory.build({
            definition: { bpm: 60, layers: [], lengthBeats: 6 },
            id: "song00000000002",
            title: "Second",
        }),
    ],
}).transient({ repeatFirstSong: true });

export { StationSnapshotFactory };
