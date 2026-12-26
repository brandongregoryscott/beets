// @vitest-environment jsdom
import { describe, afterEach, beforeEach, expect, it, vi } from "vitest";
import { ListenerService } from "@/features/listening/services/listener-service";
import { SongStatsService } from "@/features/listening/services/song-stats-service";
import { ApiEvents } from "./api-events";

type Receive = (message: MessageEvent<string>) => void;

class FakeEventSource {
    static instances: FakeEventSource[] = [];

    close = vi.fn();

    handlers = new Map<string, Receive>();

    url: string;

    constructor(url: string) {
        this.url = url;
        FakeEventSource.instances.push(this);
    }

    addEventListener(event: string, receive: Receive) {
        this.handlers.set(event, receive);
    }

    emit(event: string, data: string) {
        this.handlers.get(event)?.({ data } as MessageEvent<string>);
    }

    removeEventListener(event: string) {
        this.handlers.delete(event);
    }
}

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

        it("uses custom listener streams and only accepts the requested station", () => {
            const receive = vi.fn();
            const stop = ListenerService.subscribe("boom bap", receive);
            const [source] = FakeEventSource.instances;

            expect(source.url).toMatch(
                /\/listeners\/events\?station=boom%20bap$/
            );
            source.emit("listeners", '{"count":4,"station":"lofi"}');
            source.emit("listeners", '{"count":4,"station":"boom bap"}');
            expect(receive).toHaveBeenCalledExactlyOnceWith(4);
            stop();
        });

        it("scopes track notifications without depending on database records", () => {
            const receive = vi.fn();
            const stop = SongStatsService.subscribe("track/a", receive);
            const [source] = FakeEventSource.instances;

            expect(source.url).toMatch(/\/song-stats\/track%2Fa\/events$/);
            source.emit("song-stats", '{"songId":"other"}');
            source.emit("song-stats", '{"songId":"track/a"}');
            expect(receive).toHaveBeenCalledOnce();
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
            const stop = ListenerService.subscribe("test", receive);

            FakeEventSource.instances[0].emit(
                "listeners",
                JSON.stringify(payload)
            );
            expect(receive).not.toHaveBeenCalled();
            stop();
        });

        it.each([null, [], true, { songId: 1 }])(
            "ignores malformed track invalidations %j",
            (payload) => {
                const receive = vi.fn();
                const stop = SongStatsService.subscribe("test", receive);

                FakeEventSource.instances[0].emit(
                    "song-stats",
                    JSON.stringify(payload)
                );
                expect(receive).not.toHaveBeenCalled();
                stop();
            }
        );
    });
});
