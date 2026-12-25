import { ChakraProvider } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { system } from "@/theme";
import { routeTree } from "./generated/route-tree";

const queryClient = new QueryClient();

const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
    // eslint-disable-next-line @typescript-eslint/naming-convention -- TanStack Router requires this name for declaration merging.
    interface Register {
        router: typeof router;
    }
}

const rootElement = document.getElementById("root");

if (rootElement != null) {
    createRoot(rootElement).render(
        <StrictMode>
            <ChakraProvider value={system}>
                <QueryClientProvider client={queryClient}>
                    <RouterProvider router={router} />
                </QueryClientProvider>
            </ChakraProvider>
        </StrictMode>
    );
}
