import type { Response } from "express";
import { logStreamOpen } from "../logger.js";

/** One in-flight write and one replaceable update per browser connection. */
class SseConnection {
    close = (): void => {
        if (this.#closed) {
            return;
        }

        this.#closed = true;
        this.#pending = undefined;
        clearTimeout(this.#deadline);
        clearInterval(this.#heartbeat);
        this.response.off("close", this.close);
        // Keep the idempotent error handler for errors emitted after destroy.
        // It is owned by this response and is collected with it.
        // Destroy also releases stalled sockets whose pending writes cannot end.
        this.response.destroy();

        for (const cleanup of this.#cleanups) {
            cleanup();
        }

        this.#cleanups.clear();
    };

    #cleanups = new Set<() => void>();

    #closed = false;

    #deadline: ReturnType<typeof setTimeout> | undefined;

    #heartbeat: ReturnType<typeof setInterval>;

    #pending: string | undefined;

    #writing = false;

    constructor(readonly response: Response) {
        response.set({
            "Cache-Control": "no-cache",
            "Content-Type": "text/event-stream",
            "X-Accel-Buffering": "no",
        });
        logStreamOpen(response);
        response.on("close", this.close);
        response.on("error", this.close);
        this.#heartbeat = setInterval(() => {
            if (!this.#writing) {
                this.#write(": heartbeat\n\n");
            }
        }, 15_000);
        this.#heartbeat.unref();
    }

    onClose(cleanup: () => void): void {
        if (this.#closed) {
            cleanup();

            return;
        }

        this.#cleanups.add(cleanup);
    }

    send(event: string, payload: unknown): void {
        if (this.#closed) {
            return;
        }

        const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;

        if (this.#writing) {
            this.#pending = frame;

            return;
        }

        this.#write(frame);
    }

    #write(frame: string): void {
        this.#writing = true;
        this.#deadline = setTimeout(this.close, 10_000);
        this.#deadline.unref();

        try {
            this.response.write(frame, (error: Error | null | undefined) => {
                clearTimeout(this.#deadline);

                if (error != null) {
                    this.close();

                    return;
                }

                if (this.#closed) {
                    return;
                }

                this.#writing = false;

                const pending = this.#pending;

                this.#pending = undefined;

                if (pending != null) {
                    this.#write(pending);
                }
            });
        } catch {
            this.close();
        }
    }
}

export { SseConnection };
