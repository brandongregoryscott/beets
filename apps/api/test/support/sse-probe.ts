import { expect, vi } from "vitest";

type Frame = { data: unknown; event: string };

/** Collects the events of one stream until it is closed. */
class SseProbe {
    ended = false;

    frames: Frame[] = [];

    response: globalThis.Response | undefined;

    #abort = new AbortController();

    #reading: Promise<void> | undefined;

    async close(): Promise<void> {
        this.#abort.abort();
        await this.#reading;
    }

    async next(): Promise<Frame | undefined> {
        await vi.waitFor(() => expect(this.frames.length).toBeGreaterThan(0));

        return this.frames.shift();
    }

    async open(url: string): Promise<void> {
        this.response = await fetch(url, { signal: this.#abort.signal });
        expect(this.response.status).toBe(200);

        const { body } = this.response;

        if (body == null) {
            throw new Error("Missing stream body");
        }

        const reader = body.getReader();

        this.#reading = (async () => {
            let pending = "";
            const decoder = new TextDecoder();

            try {
                while (true) {
                    const { done, value } = await reader.read();

                    if (done) {
                        return;
                    }

                    pending += decoder.decode(value, { stream: true });

                    let boundary: number;

                    while ((boundary = pending.indexOf("\n\n")) >= 0) {
                        const frame = pending.slice(0, boundary);

                        pending = pending.slice(boundary + 2);

                        const event = /^event: (.+)$/m.exec(frame)?.[1];
                        const data = /^data: (.+)$/m.exec(frame)?.[1];

                        if (event != null && data != null) {
                            this.frames.push({ data: JSON.parse(data), event });
                        }
                    }
                }
            } catch {
                // A server shutdown or local abort normally ends the stream.
            } finally {
                this.ended = true;
                reader.releaseLock();
            }
        })();
    }
}

export { SseProbe };
