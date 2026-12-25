import type { SongLayer } from "./song-layer.js";

/** The saved musical document. Playback and the sequencer derive from this. */
type SongDefinition = {
    ambience: {
        fadeSeconds: number;
        gain: number;
        sampleId: string;
    }[];
    beatsPerBar: 4;
    bpm: number;
    fadeOutSeconds: number;
    key: string;
    layers: SongLayer[];
    lengthBeats: number;
    mode: string;
    schemaVersion: 1;
    sections: {
        id: string;
        lengthBeats: number;
        name: string;
        startBeat: number;
    }[];
};

export type { SongDefinition };
