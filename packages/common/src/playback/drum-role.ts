import type { ObjectValues } from "./object-values.js";

type DrumRole = ObjectValues<typeof DrumRoles>;

/**
 * What kind of drum a folder holds, inferred from its name.
 */
const DrumRoles = {
    Clap: "clap",
    ClosedHat: "closed-hat",
    Crash: "crash",
    Kick: "kick",
    OpenHat: "open-hat",
    Percussion: "percussion",
    Ride: "ride",
    Rimshot: "rimshot",
    Shaker: "shaker",
    Snare: "snare",
    Tom: "tom",
} as const;

export type { DrumRole };
export { DrumRoles };
