import { SongEventFactory as BaseSongEventFactory } from "@beets/common/testing";

const SongEventFactory = BaseSongEventFactory.params({
    atBeat: 0.02,
    id: "kick-1",
});

export { SongEventFactory };
