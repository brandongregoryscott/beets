import type { FEEDBACK_ACTIONS } from "../constants/feedback-actions.js";

type FeedbackAction = (typeof FEEDBACK_ACTIONS)[number];

export type { FeedbackAction };
