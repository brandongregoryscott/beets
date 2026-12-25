import { Box, HStack } from "@chakra-ui/react";
import { Link } from "@tanstack/react-router";
import { ADMIN_SECTIONS } from "@/constants";
import { Sitemap } from "@/sitemap";

function AdminNavigation() {
    return (
        <HStack aria-label="Admin navigation" as="nav" flexWrap="wrap" gap="2">
            {[{ title: "Overview", to: Sitemap.Admin }, ...ADMIN_SECTIONS].map(
                ({ title, to }) => (
                    <Box
                        asChild={true}
                        css={{
                            "&[data-status=active]": {
                                bg: "ink",
                                color: "paper",
                                textDecoration: "none",
                            },
                        }}
                        key={to}
                        px="3"
                        py="2">
                        <Link
                            activeOptions={{ exact: to === Sitemap.Admin }}
                            to={to}>
                            {title}
                        </Link>
                    </Box>
                )
            )}
        </HStack>
    );
}

export { AdminNavigation };
