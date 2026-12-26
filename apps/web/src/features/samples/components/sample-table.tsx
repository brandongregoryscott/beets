import type { PreparedSample } from "@beets/common";
import { Box } from "@chakra-ui/react";
import { AdminTable } from "@/components";
import { SampleUtils } from "@/utilities/sample-utils";
import { SampleTableCell } from "./sample-table-cell";

type SampleTableProps = {
    loadingId?: string;

    /** Selecting is not auditioning: a row can be inspected in silence */
    onSelect: (sample: PreparedSample) => void;

    /** Play, or stop if this sample is the one playing */
    onToggle: (sample: PreparedSample) => void;

    /** The sample playing right now, if any */
    playingId: string | undefined;

    samples: PreparedSample[];

    selectedId: string | undefined;
};

/** Prep output for review, highlighting anything it was unsure of. */
function SampleTable(props: SampleTableProps) {
    const { loadingId, onSelect, onToggle, playingId, samples, selectedId } =
        props;

    return (
        <AdminTable label="Samples">
            <thead>
                <tr>
                    {[
                        "sample",
                        "type",
                        "bars",
                        "length",
                        "fit",
                        "conf",
                        "key",
                        "pitch",
                        "slices",
                        "",
                    ].map((heading) => (
                        <th key={heading} scope="col">
                            {heading}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {samples.map((sample) => {
                    const isLoading = sample.id === loadingId;
                    const isPlaying = sample.id === playingId;
                    const label = isPlaying ? "Stop" : "Audition";
                    const icon = isPlaying ? "■" : "▶";

                    function handleSelectSample() {
                        onSelect(sample);
                    }

                    function handleToggleSample(event: React.MouseEvent) {
                        event.stopPropagation();
                        onToggle(sample);
                    }

                    return (
                        <Box
                            as="tr"
                            backgroundColor={
                                sample.id === selectedId ? "#e0e0e0" : "white"
                            }
                            cursor="pointer"
                            key={sample.id}
                            onClick={handleSelectSample}>
                            <SampleTableCell>
                                {sample.name ?? sample.id}
                            </SampleTableCell>
                            <SampleTableCell>{sample.type}</SampleTableCell>
                            <SampleTableCell>
                                {sample.bars ?? "—"}
                            </SampleTableCell>
                            <SampleTableCell>
                                {sample.duration.toFixed(2)}s
                            </SampleTableCell>
                            <SampleTableCell>{sample.fit}</SampleTableCell>
                            <SampleTableCell
                                flag={SampleUtils.needsReview(sample)}>
                                {sample.fitConfidence.toFixed(2)}
                            </SampleTableCell>
                            <SampleTableCell>
                                {sample.key == null
                                    ? "—"
                                    : `${sample.key} ${sample.mode ?? ""}`}
                            </SampleTableCell>
                            <SampleTableCell>
                                {sample.pitch ?? "—"}
                            </SampleTableCell>
                            <SampleTableCell>
                                {sample.slices?.length ?? "—"}
                            </SampleTableCell>
                            <SampleTableCell>
                                <Box
                                    aria-label={`${isLoading ? "Cancel loading" : label} ${sample.name ?? sample.id}`}
                                    as="button"
                                    background="none"
                                    border="none"
                                    cursor="pointer"
                                    // The row selects; the button plays, so
                                    // one does not imply the other
                                    onClick={handleToggleSample}
                                    padding={0}>
                                    {isLoading ? "…" : icon}
                                </Box>
                            </SampleTableCell>
                        </Box>
                    );
                })}
            </tbody>
        </AdminTable>
    );
}

export { SampleTable };
