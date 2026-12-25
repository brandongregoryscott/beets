import type { Response } from "express";
import { ApiRoutes } from "@beets/common";
import { Controller, Get, Inject, Res } from "@nestjs/common";
import type { ApplicationSettings } from "./application-settings.js";
import { APPLICATION_SETTINGS } from "./application-settings.js";

@Controller()
class HealthController {
    constructor(
        @Inject(APPLICATION_SETTINGS) readonly settings: ApplicationSettings
    ) {}

    @Get(ApiRoutes.Health)
    getHealth() {
        return { ok: true };
    }

    @Get(ApiRoutes.Ready)
    getReadiness(@Res() response: Response): void {
        const ready =
            !this.settings.isStopped() && (this.settings.isReady?.() ?? false);

        response
            .set("Cache-Control", "no-store")
            .status(ready ? 200 : 503)
            .json({ ok: ready });
    }
}

export { HealthController };
