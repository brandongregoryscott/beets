import { Card, SimpleGrid } from "@chakra-ui/react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AdminLayout } from "@/components/admin/admin-layout";
import { ADMIN_SECTIONS } from "@/constants";

const Route = createFileRoute("/admin/")({ component: AdminIndexPage });

function AdminIndexPage() {
    return (
        <AdminLayout
            description="Manage your songs, stations and sample library."
            title="Admin">
            <SimpleGrid columns={{ base: 1, md: 2 }} gap="6">
                {ADMIN_SECTIONS.map(({ description, title, to }) => (
                    <Card.Root
                        _hover={{ boxShadow: "brutalHover" }}
                        asChild={true}
                        key={to}>
                        <Link style={{ textDecoration: "none" }} to={to}>
                            <Card.Body gap="3" padding="6">
                                <Card.Title as="h2">{title} →</Card.Title>
                                <Card.Description color="muted">
                                    {description}
                                </Card.Description>
                            </Card.Body>
                        </Link>
                    </Card.Root>
                ))}
            </SimpleGrid>
        </AdminLayout>
    );
}

// eslint-disable-next-line collation/export-matches-filename
export { Route };
