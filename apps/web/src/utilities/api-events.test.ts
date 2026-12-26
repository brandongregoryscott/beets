// @vitest-environment jsdom
import { describe, afterEach, beforeEach, expect, it, vi } from "vitest";
import { FakeEventSource } from "@/test/fake-event-source";
import { ApiEvents } from "./api-events";

describe("ApiEvents", () => {
    describe(".subscribe", () => {
        beforeEach(() => {
            FakeEventSource.instances = [];
            vi.stubGlobal("EventSource", FakeEventSource);
        });

        afterEach(() => vi.unstubAllGlobals());

        it("delivers named events and tolerates malformed messages", () => {
            const receive = vi.fn();
            const stop = ApiEvents.subscribe(
                "/api/events",
                "listeners",
                receive
            );
            const [source] = FakeEventSource.instances;

            source.emit("listeners", "invalid json");
            source.emit("listeners", '{"count":2}');
            expect(receive).toHaveBeenCalledExactlyOnceWith({ count: 2 });
            stop();
        });

        it("closes subscriptions and ignores callbacks queued before cleanup", () => {
            const receive = vi.fn();
            const stop = ApiEvents.subscribe(
                "/api/events",
                "listeners",
                receive
            );
            const [source] = FakeEventSource.instances;
            const queued = source.handlers.get("listeners");

            stop();
            queued?.({ data: '{"count":3}' } as MessageEvent<string>);
            expect(source.close).toHaveBeenCalledOnce();
            expect(source.handlers.size).toBe(0);
            expect(receive).not.toHaveBeenCalled();
        });

        it("disconnects while the page is hidden and reconnects when it returns", () => {
            const receive = vi.fn();
            const stop = ApiEvents.subscribe(
                "/api/events",
                "listeners",
                receive
            );

            // The first load also fires pageshow, which must not connect twice.
            window.dispatchEvent(new Event("pageshow"));
            expect(FakeEventSource.instances).toHaveLength(1);

            window.dispatchEvent(new Event("pagehide"));
            expect(FakeEventSource.instances[0].close).toHaveBeenCalledOnce();

            window.dispatchEvent(new Event("pageshow"));
            expect(FakeEventSource.instances).toHaveLength(2);
            FakeEventSource.instances[1].emit("listeners", '{"count":2}');
            expect(receive).toHaveBeenCalledExactlyOnceWith({ count: 2 });

            stop();
            expect(FakeEventSource.instances[1].close).toHaveBeenCalledOnce();
            window.dispatchEvent(new Event("pageshow"));
            expect(FakeEventSource.instances).toHaveLength(2);
        });
    });
});
