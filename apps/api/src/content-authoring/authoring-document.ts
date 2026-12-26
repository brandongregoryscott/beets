import {
    applyDecorators,
    SetMetadata,
    UseGuards,
    UseInterceptors,
} from "@nestjs/common";
import type { AuthoringDocumentOptions } from "./authoring-document-metadata.js";
import { AuthoringBodyInterceptor } from "./authoring-body-interceptor.js";
import { AUTHORING_DOCUMENT } from "./authoring-document-metadata.js";
import { AuthoringGuard } from "./authoring-guard.js";

function AuthoringDocument(options: AuthoringDocumentOptions) {
    return applyDecorators(
        SetMetadata(AUTHORING_DOCUMENT, options),
        UseGuards(AuthoringGuard),
        UseInterceptors(AuthoringBodyInterceptor)
    );
}

export { AuthoringDocument };
