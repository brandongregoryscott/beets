import { vi } from "vitest";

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

export { FakeEventSource };
