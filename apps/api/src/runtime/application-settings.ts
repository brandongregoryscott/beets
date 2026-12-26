import type { Logger } from "pino";
import type { TrustProxy } from "../config/api-config.js";
import type { FeedbackPolicy } from "../song-stats/feedback-policy.js";

type AppOptions = {
    feedback?: FeedbackPolicy;
    isReady?: () => boolean;
    localAuthoring?: boolean;
    logger?: Logger;
    songWriteToken?: string;
    trustProxy?: TrustProxy;
};

type ApplicationSettings = AppOptions & {
    isStopped: () => boolean;
};

const APPLICATION_SETTINGS = Symbol("ApplicationSettings");

export { APPLICATION_SETTINGS };
export type { ApplicationSettings, AppOptions };
