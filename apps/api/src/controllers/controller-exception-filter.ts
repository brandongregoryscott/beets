import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import type { Response } from "express";
import { Catch, HttpException } from "@nestjs/common";
import { logRequestError } from "../logger.js";

@Catch()
class ControllerExceptionFilter implements ExceptionFilter {
    catch(error: unknown, host: ArgumentsHost): void {
        const response = host.switchToHttp().getResponse<Response>();

        if (error instanceof HttpException) {
            if (!response.headersSent) {
                response.status(error.getStatus()).json(error.getResponse());
            }

            return;
        }

        logRequestError(response, error);

        if (response.headersSent) {
            response.destroy();

            return;
        }

        response.status(500).json({ error: "internal server error" });
    }
}

export { ControllerExceptionFilter };
