import {
    SampleFactory,
    StationSnapshotFactory as BaseStationSnapshotFactory,
} from "@beets/common/testing";
import { SongFactory } from "./song-factory";

const StationSnapshotFactory = BaseStationSnapshotFactory.params({
    samples: [SampleFactory.build()],
    songs: [SongFactory.build()],
    station: { name: "Test station" },
});

export { StationSnapshotFactory };
