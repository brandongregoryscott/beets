import type { DrumRole } from "@beets/common";
import { DrumRoles } from "@beets/common";

/**
 * Folder-name fragments that identify each role, checked in order.
 */
const ROLE_PATTERNS: [DrumRole, RegExp][] = [
    [DrumRoles.ClosedHat, /closed.*(hat|hh)|\bch\b|closedhat/],
    [DrumRoles.OpenHat, /open.*(hat|hh)|\boh\b|openhat/],
    [DrumRoles.Kick, /kick|\bbd\b|bassdrum/],
    [DrumRoles.Snare, /snare|\bsd\b|\bsnr\b/],
    [DrumRoles.Clap, /clap/],
    [DrumRoles.Rimshot, /rim|sidestick/],
    [DrumRoles.Ride, /ride/],
    [DrumRoles.Crash, /crash|cymbal/],
    [DrumRoles.Tom, /tom/],
    [DrumRoles.Shaker, /shaker|tamb/],
    [DrumRoles.Percussion, /perc/],
    // A bare "hat" or "hh" is a closed hat by convention
    [DrumRoles.ClosedHat, /hat|\bhh\b/],
];

class DrumRoleUtils {
    /** Falls back to percussion for unrecognised names. */
    static fromFolder(folder: string): DrumRole {
        const lower = folder.toLowerCase();
        const match = ROLE_PATTERNS.find(([, pattern]) => pattern.test(lower));

        return match?.[0] ?? DrumRoles.Percussion;
    }
}

export { DrumRoleUtils };
