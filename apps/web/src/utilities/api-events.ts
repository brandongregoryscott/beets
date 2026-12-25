class ApiEvents {
    /** Native EventSource reconnects automatically; each connection receives fresh state. */
    static subscribe(
        url: string,
        event: string,
        onData: (data: unknown) => void
    ): () => void {
        const source = new EventSource(url);
        let active = true;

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

        source.addEventListener(event, receive);

        return () => {
            active = false;
            source.removeEventListener(event, receive);
            source.close();
        };
    }
}

export { ApiEvents };
