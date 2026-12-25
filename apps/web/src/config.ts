const config = {
    API_URL: import.meta.env.VITE_API_URL as string,
    get localAuthoring() {
        if (!import.meta.env.DEV) {
            return false;
        }

        try {
            const url = new URL(this.API_URL);

            return (
                ["http:", "https:"].includes(url.protocol) &&
                ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
            );
        } catch {
            return false;
        }
    },
};

export { config };
