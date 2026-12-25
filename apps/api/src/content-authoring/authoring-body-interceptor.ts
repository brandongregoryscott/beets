import type {
    CallHandler,
    ExecutionContext,
    NestInterceptor,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { HttpException, Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import express from "express";
import type { AuthoringDocumentOptions } from "./authoring-document-metadata.js";
import { AUTHORING_DOCUMENT } from "./authoring-document-metadata.js";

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

export { AuthoringBodyInterceptor };
