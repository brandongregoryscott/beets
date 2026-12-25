import type { Sample } from "@beets/common";
import { useQuery } from "@tanstack/react-query";
import { SamplesService } from "@/services/samples-service";
import { SampleUtils } from "@/utilities/sample-utils";

function useSampleLibrary() {
    const { data, error, isLoading } = useQuery({
        networkMode: "always",
        queryFn: (context) => SamplesService.list(context.signal),
        queryKey: ["samples"],
        refetchOnWindowFocus: false,
        retry: false,
        select: sortSamplesForPlayback,
    });

    return {
        error: error == null ? undefined : String(error),
        isLoading,
        samples: data ?? [],
    };
}

function sortSamplesForPlayback(records: Sample[]) {
    const samples = records.map((record) => SampleUtils.forPlayback(record));

    // eslint-disable-next-line collation/prefer-lodash -- Keep locale ordering; sortBy uses lexical ordering.
    return samples.sort((left, right) =>
        (left.name ?? left.id).localeCompare(right.name ?? right.id)
    );
}

export { useSampleLibrary };
