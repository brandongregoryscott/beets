import { ApiConfig } from "./config/api-config.js";
import { logger } from "./logger.js";
import { ApiServer } from "./runtime/api-server.js";

/** Lets the graceful shutdown deadline close connections before a forced exit. */
const FORCED_EXIT_GRACE_MS = 2000;

const config = ApiConfig.parse(process.env);

if (config.isErr) {
    logger.error(
        { event: "invalid-config", fields: config.error.fields },
        "invalid-config"
    );
    process.exitCode = 1;
} else {
    const server = new ApiServer(config.value, logger);
    let shuttingDown = false;

    const shutdown = () => {
        if (shuttingDown) {
            return;
        }

        shuttingDown = true;

        const deadline = setTimeout(() => {
            logger.error({ event: "forced-exit" }, "forced-exit");
            process.exit(1);
        }, config.value.shutdownTimeoutMs + FORCED_EXIT_GRACE_MS);

        void server
            .stop()
            .then(() => {
                clearTimeout(deadline);
                process.off("SIGTERM", shutdown);
                process.off("SIGINT", shutdown);
            })
            .catch(() => {
                logger.error({ event: "shutdown-failed" }, "shutdown-failed");
                process.exit(1);
            });
    };

    process.on("SIGTERM", shutdown);
    process.on("SIGINT", shutdown);

    const result = await server.start();

    if (result.isErr && !shuttingDown) {
        logger.error(
            {
                err: "cause" in result.error ? result.error.cause : undefined,
                event: "startup-failed",
                kind: result.error.kind,
            },
            "startup-failed"
        );
        process.exitCode = 1;
        shutdown();
    }
}
