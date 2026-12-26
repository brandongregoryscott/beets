class ApiEvents {
    /**
     * Native EventSource reconnects automatically; each connection receives
     * fresh state. Browsers can keep a page after the user leaves it, so the
     * connection closes then and reopens if they come back. Otherwise, old
     * pages count as listeners and use up the browser's connections.
     */
    static subscribe(
        url: string,
        event: string,
        onData: (data: unknown) => void
    ): () => void {
        let active = true;
        let source: EventSource | undefined;

        const receive = (message: MessageEvent<string>) => {
            if (!active) {
                return;
            }

            let data: unknown;

            try {
                data = JSON.parse(message.data);
            } catch {
                return;
            }

            onData(data);
        };

        const connect = () => {
            if (source != null) {
                return;
            }

            source = new EventSource(url);
            source.addEventListener(event, receive);
        };

        const disconnect = () => {
            source?.removeEventListener(event, receive);
            source?.close();
            source = undefined;
        };

        connect();
        window.addEventListener("pagehide", disconnect);
        window.addEventListener("pageshow", connect);

        return () => {
            active = false;
            window.removeEventListener("pagehide", disconnect);
            window.removeEventListener("pageshow", connect);
            disconnect();
        };
    }
}

export { ApiEvents };
