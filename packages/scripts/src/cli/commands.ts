import { ExportContent } from "../export-content.ts";
import { GenerateSongs } from "../generate-songs.ts";
import { ImportContent } from "../import-content.ts";
import { MakePlaceholderKit } from "../make-placeholder-kit.ts";
import { PrepSamples } from "../prep-samples.ts";
import { UploadSamples } from "../upload-samples.ts";

const commands = {
    "export-content": ExportContent,
    "generate-songs": GenerateSongs,
    "import-content": ImportContent,
    "make-placeholder-kit": MakePlaceholderKit,
    "prep-samples": PrepSamples,
    "upload-samples": UploadSamples,
};

export { commands };
