import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import type { Request, Response } from "express";
import { Catch, HttpException } from "@nestjs/common";
import type { ApplicationSettings } from "../runtime/application-settings.js";
import { logRequestError } from "../logger.js";

@Catch()
class ControllerExceptionFilter implements ExceptionFilter {
    constructor(
        readonly onUnexpectedError: ApplicationSettings["onUnexpectedError"]
    ) {}

    catch(error: unknown, host: ArgumentsHost): void {
        const request = host.switchToHttp().getRequest<Request>();
        const response = host.switchToHttp().getResponse<Response>();

        if (error instanceof HttpException) {
            if (!response.headersSent) {
                response.status(error.getStatus()).json(error.getResponse());
            }

            return;
        }

        logRequestError(response, error);
        this.onUnexpectedError(error, {
            method: request.method,
            route: String(request.route?.path ?? "unmatched"),
        });

        if (response.headersSent) {
            response.destroy();

            return;
        }

        response.status(500).json({ error: "internal server error" });
    }
}

export { ControllerExceptionFilter };
