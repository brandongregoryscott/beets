/* eslint-disable collation/export-matches-filename, collation/consistent-filename-casing */
import { createRootRoute, Outlet } from "@tanstack/react-router";
import { AppToaster } from "@/components/app-toaster";

const Route = createRootRoute({
    component: RootLayout,
});

function RootLayout() {
    return (
        <>
            <Outlet />
            <AppToaster />
        </>
    );
}

export { Route };
