import { Button } from "@chakra-ui/react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { DEFAULT_STATION_ID } from "@/constants";
import { StationScreen } from "@/features/listening/station-screen";
import { Sitemap } from "@/sitemap";

const Route = createFileRoute("/")({ component: HomePage });

function HomePage() {
    return (
        <>
            {import.meta.env.DEV && (
                <Button
                    asChild={true}
                    position="fixed"
                    right="4"
                    size="sm"
                    top="4"
                    zIndex="docked">
                    <Link to={Sitemap.Admin}>Admin</Link>
                </Button>
            )}
            <StationScreen stationId={DEFAULT_STATION_ID} />
        </>
    );
}

// eslint-disable-next-line collation/export-matches-filename
export { Route };
