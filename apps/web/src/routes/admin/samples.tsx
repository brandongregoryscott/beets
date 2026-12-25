import { createFileRoute } from "@tanstack/react-router";
import { SamplesPage } from "@/features/samples/samples-page";

const Route = createFileRoute("/admin/samples")({ component: SamplesPage });

// eslint-disable-next-line collation/export-matches-filename
export { Route };
