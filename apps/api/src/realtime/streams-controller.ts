import type { OnModuleDestroy } from "@nestjs/common";
import type { Request, Response } from "express";
import { ApiEvents, ApiIdentifiers, ApiRoutes } from "@beets/common";
import { Controller, Get, Inject, Req, Res } from "@nestjs/common";
import { ListenerPresence } from "../listeners/listener-presence.js";
import { SongStatsEvents } from "./song-stats-events.js";
import { SseConnection } from "./sse-connection.js";

@Controller()
class StreamsController implements OnModuleDestroy {
    #connections = new Set<SseConnection>();

    #stopped = false;

    constructor(
        @Inject(ListenerPresence) readonly presence: ListenerPresence,
        @Inject(SongStatsEvents) readonly events: SongStatsEvents
    ) {}

    @Get(ApiRoutes.ListenerCount)
    count(@Req() request: Request, @Res() response: Response): void {
        const { station } = request.query;

        if (station == null || station === "") {
            response.json(this.presence.count());

            return;
        }

        if (!ApiIdentifiers.isStationId(station)) {
            response.status(400).json({ error: "invalid station" });

            return;
        }

        response.json(this.presence.count(station));
    }

    /** Open streams would otherwise keep the HTTP server from closing. */
    onModuleDestroy(): void {
        this.#stopped = true;

        for (const connection of this.#connections) {
            connection.close();
        }
    }

    @Get(ApiRoutes.ListenerEvents)
    streamListeners(@Req() request: Request, @Res() response: Response): void {
        const { station } = request.query;

        if (!ApiIdentifiers.isStationId(station)) {
            response.status(400).json({ error: "invalid station" });

            return;
        }

        const connection = this.#open(response);

        if (connection == null) {
            return;
        }

        connection.onClose(
            this.presence.join(station, (count) => {
                connection.send(ApiEvents.Listeners, count);
            })
        );
    }

    @Get(ApiRoutes.SongStatsEvents)
    streamSongStats(@Req() request: Request, @Res() response: Response): void {
        const { songId } = request.params;

        if (!ApiIdentifiers.isSongId(songId)) {
            response.status(400).json({ error: "invalid songId" });

            return;
        }

        const connection = this.#open(response);

        if (connection == null) {
            return;
        }

        connection.onClose(
            this.events.watch(songId, () => {
                connection.send(ApiEvents.SongStats, { songId });
            })
        );
    }

    #open(response: Response): SseConnection | undefined {
        if (this.#stopped) {
            response.status(503).json({ error: "streams unavailable" });

            return;
        }

        const connection = new SseConnection(response);

        this.#connections.add(connection);

        connection.onClose(() => this.#connections.delete(connection));

        return connection;
    }
}

export { StreamsController };
