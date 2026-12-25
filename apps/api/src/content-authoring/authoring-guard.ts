import type { CanActivate, ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import { HttpException, Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { isEmpty } from "lodash-es";
import type { ApplicationSettings } from "../runtime/application-settings.js";
import type { AuthoringDocumentOptions } from "./authoring-document-metadata.js";
import { APPLICATION_SETTINGS } from "../runtime/application-settings.js";
import { AUTHORING_DOCUMENT } from "./authoring-document-metadata.js";

@Injectable()
class AuthoringGuard implements CanActivate {
    constructor(
        @Inject(APPLICATION_SETTINGS) readonly settings: ApplicationSettings,
        @Inject(Reflector) readonly reflector: Reflector
    ) {}

    canActivate(context: ExecutionContext): boolean {
        if (this.settings.localAuthoring === true) {
            return true;
        }

        const options = this.reflector.get<AuthoringDocumentOptions>(
            AUTHORING_DOCUMENT,
            context.getHandler()
        );
        const token = this.settings.songWriteToken;

        if (token == null || isEmpty(token)) {
            throw new HttpException(
                {
                    error:
                        options.disabledMessage ??
                        "Content authoring is disabled",
                },
                403
            );
        }

        const request = context.switchToHttp().getRequest<Request>();

        if (request.get("Authorization") !== `Bearer ${token}`) {
            throw new HttpException({ error: "Invalid authoring token" }, 401);
        }

        return true;
    }
}

export { AuthoringGuard };
