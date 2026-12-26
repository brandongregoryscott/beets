import type { SampleType, DrumRole } from "@beets/common";
import { isEmpty } from "lodash-es";
import { readdir } from "node:fs/promises";
import { extname, join, relative, sep } from "node:path";
import { DrumRoleUtils } from "./drum-role-utils.ts";

type SourceFile = {
    /** Bank the sample came from, for drums: the folder under drums/ */
    bank?: string;

    /** Folder a loop or chop came from, used to select it. */
    group?: string;

    /** Unique id: the source path below samples-src, without its extension. */
    id: string;

    path: string;

    /** Which drum this is, inferred from its folder name */
    role?: DrumRole;

    /** Station folder the sample belongs to, e.g. "boombap" */
    station: string;

    type: SampleType;
};

const AUDIO_EXTENSIONS = [".aif", ".aiff", ".flac", ".mp3", ".ogg", ".wav"];

/**
 * Type directories whose first subfolder names a group a station can ask for.
 */
const GROUPED_TYPES = ["ambience", "chops", "loops", "one-shots"];

/** Directory name to sample type. */
const TYPE_DIRECTORIES: Record<string, SampleType> = {
    ambience: "ambience",
    chops: "chop-source",
    drums: "one-shot",
    loops: "loop",
    "one-shots": "one-shot",
};

/** Walks <root>/<station>/<type>/..., skipping unrecognised directories. */
class SourceTree {
    static async discover(root: string): Promise<SourceFile[]> {
        const files = await walk(root);

        return files.flatMap((path) => {
            const parsed = SourceTree.parsePath(root, path);

            return parsed == null ? [] : [parsed];
        });
    }

    /**
     * Derives station, type and id from a path, or null when the layout does
     * not match.
     */
    static parsePath(root: string, path: string): null | SourceFile {
        const segments = relative(root, path).split(sep);

        if (segments.length < 3) {
            return null;
        }

        const [station, typeDirectory, ...rest] = segments;
        const type = TYPE_DIRECTORIES[typeDirectory];

        if (type == null) {
            return null;
        }

        // Drums may be laid out as drums/<role>/<file> or
        // drums/<bank>/<role>/<file>.
        const isGrouped =
            GROUPED_TYPES.includes(typeDirectory) && rest.length >= 2;
        const group = isGrouped ? rest[0] : undefined;

        const isDrums = typeDirectory === "drums";
        const hasBank = isDrums && rest.length >= 3;
        const hasRole = isDrums && rest.length >= 2;

        const bank = hasBank ? rest[0] : undefined;
        const roleFolder = hasBank ? rest[1] : rest[0];

        // The same filename may appear in several folders, so the id is the
        // path.
        const stem = rest[rest.length - 1].replace(/\.[^.]+$/, "");

        if (isEmpty(stem)) {
            return null;
        }

        const id = [station, typeDirectory, ...rest.slice(0, -1), stem]
            .map(safeName)
            .join("/");

        return {
            id,
            path,
            station,
            type,
            ...(bank == null ? {} : { bank }),
            ...(group == null ? {} : { group }),
            ...(hasRole ? { role: DrumRoleUtils.fromFolder(roleFolder) } : {}),
        };
    }

    static get audioExtensions(): string[] {
        return [...AUDIO_EXTENSIONS];
    }

    static get typeDirectories(): string[] {
        return Object.keys(TYPE_DIRECTORIES);
    }
}

/**
 * Keeps a filename as its id, replacing only "#" and "%", which break in a URL.
 */
function safeName(value: string): string {
    return value.replace(/[#%]/g, "-");
}

async function walk(directory: string): Promise<string[]> {
    const entries = await readdir(directory, { withFileTypes: true });

    const nested = await Promise.all(
        entries.map(async (entry) => {
            const path = join(directory, entry.name);

            if (entry.isDirectory()) {
                return walk(path);
            }

            return AUDIO_EXTENSIONS.includes(extname(entry.name).toLowerCase())
                ? [path]
                : [];
        })
    );

    return nested.flat();
}

export { SourceTree };
export type { SourceFile };
