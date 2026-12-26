import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement } from "react";
import { onTestFinished, vi } from "vitest";
import { renderHook } from "./render-hook";

/** Mounts a hook with its own query cache and cleans up after the test. */
async function renderQueryHook<Props, Result>(
    hook: (props: Props) => Result,
    props: NoInfer<Props>
) {
    const client = new QueryClient({
        defaultOptions: { queries: { gcTime: 0, retry: false } },
    });
    const rendered = await renderHook(hook, props, ({ children }) =>
        createElement(QueryClientProvider, { client }, children)
    );

    onTestFinished(async () => {
        await rendered.unmount();
        client.clear();
    });

    return rendered;
}

/** Waits for queries and mutations to reach the expected state. */
async function settle(assert: () => void) {
    await vi.waitFor(async () => {
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert();
    });
}

export { renderQueryHook, settle };
