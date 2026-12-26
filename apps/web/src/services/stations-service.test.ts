// @vitest-environment jsdom
import { describe, afterEach, beforeEach, expect, it, vi } from "vitest";
import { FakeEventSource } from "@/test/fake-event-source";
import { StationsService } from "./stations-service";

describe("StationsService", () => {
    describe("subscribeToListeners", () => {
        beforeEach(() => {
            FakeEventSource.instances = [];
            vi.stubGlobal("EventSource", FakeEventSource);
        });

        afterEach(() => vi.unstubAllGlobals());

        it("uses custom listener streams and only accepts the requested station", () => {
            const receive = vi.fn();
            const stop = StationsService.subscribeToListeners(
                "boom bap",
                receive
            );
            const [source] = FakeEventSource.instances;

            expect(source.url).toMatch(
                /\/listeners\/events\?station=boom%20bap$/
            );
            source.emit("listeners", '{"count":4,"station":"lofi"}');
            source.emit("listeners", '{"count":4,"station":"boom bap"}');
            expect(receive).toHaveBeenCalledExactlyOnceWith(4);
            stop();
        });

        it.each([
            null,
            [],
            true,
            { count: "4", station: "test" },
            { count: -1, station: "test" },
            { count: 1.5, station: "test" },
        ])("ignores malformed listener payload %j", (payload) => {
            const receive = vi.fn();
            const stop = StationsService.subscribeToListeners("test", receive);

            FakeEventSource.instances[0].emit(
                "listeners",
                JSON.stringify(payload)
            );
            expect(receive).not.toHaveBeenCalled();
            stop();
        });
    });
});
