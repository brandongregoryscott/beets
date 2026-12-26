import { Box, Flex } from "@chakra-ui/react";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { Sitemap } from "@/sitemap";
import { AdminNavigation } from "./admin/components/admin-navigation";

const Route = createFileRoute("/admin")({ component: AdminLayout });

function AdminLayout() {
    return (
        <Box height="100dvh" overflowY="auto" scrollbarGutter="stable">
            <Box
                _focusVisible={{ left: "4", top: "4" }}
                asChild={true}
                left="-10000px"
                position="absolute"
                zIndex="skipNav">
                <a href="#admin-content">Skip to content</a>
            </Box>
            <Box as="header" borderBottom="2px solid" borderColor="ink">
                <Flex
                    alignItems="center"
                    columnGap="6"
                    flexWrap="wrap"
                    fontSize="sm"
                    margin="0 auto"
                    maxWidth="1440px"
                    px={{ base: "4", md: "8" }}
                    py="5"
                    rowGap="2">
                    <Link to={Sitemap.Home}>← Listen</Link>
                    <AdminNavigation />
                </Flex>
            </Box>
            <Box
                as="main"
                id="admin-content"
                margin="0 auto"
                maxWidth="1440px"
                minWidth="0"
                px={{ base: "4", md: "8" }}
                py={{ base: "6", md: "8" }}
                tabIndex={-1}>
                <Outlet />
            </Box>
        </Box>
    );
}

// eslint-disable-next-line collation/export-matches-filename
export { Route };
