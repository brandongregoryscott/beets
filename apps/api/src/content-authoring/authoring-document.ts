import type {
    CallHandler,
    ExecutionContext,
    NestInterceptor,
    CanActivate,
} from "@nestjs/common";
import type { Request, Response } from "express";
import {
    HttpException,
    Inject,
    Injectable,
    applyDecorators,
    SetMetadata,
    UseGuards,
    UseInterceptors,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import express from "express";
import { isEmpty } from "lodash-es";
import type { ApplicationSettings } from "../runtime/application-settings.js";
import { APPLICATION_SETTINGS } from "../runtime/application-settings.js";

type AuthoringDocumentOptions = {
    disabledMessage?: string;
    invalidJson: string;
    limit: string;
    tooLarge: string;
};

const AUTHORING_DOCUMENT = Symbol("AuthoringDocument");

function AuthoringDocument(options: AuthoringDocumentOptions) {
    return applyDecorators(
        SetMetadata(AUTHORING_DOCUMENT, options),
        UseGuards(AuthoringGuard),
        UseInterceptors(AuthoringBodyInterceptor)
    );
}

/** Parse only after the authoring guard succeeds, with the endpoint's own limit. */
@Injectable()
class AuthoringBodyInterceptor implements NestInterceptor {
    constructor(@Inject(Reflector) readonly reflector: Reflector) {}

    async intercept(context: ExecutionContext, next: CallHandler) {
        const options = this.reflector.get<AuthoringDocumentOptions>(
            AUTHORING_DOCUMENT,
            context.getHandler()
        );
        const request = context.switchToHttp().getRequest<Request>();
        const response = context.switchToHttp().getResponse<Response>();

        try {
            await new Promise<void>((resolve, reject) => {
                express.json({ limit: options.limit })(
                    request,
                    response,
                    (error?: unknown) => {
                        if (error != null) {
                            reject(error);
                        } else {
                            resolve();
                        }
                    }
                );
            });
        } catch (error) {
            if (error != null && typeof error === "object" && "type" in error) {
                if (error.type === "entity.parse.failed") {
                    throw new HttpException(
                        { error: options.invalidJson },
                        400
                    );
                }

                if (error.type === "entity.too.large") {
                    throw new HttpException({ error: options.tooLarge }, 413);
                }
            }

            throw error;
        }

        return next.handle();
    }
}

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

export { AuthoringDocument };
