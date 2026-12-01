import type { FeedbackCategory } from "./feedbackApi";

/**
 * The contact form's bridge to the feedback inbox.
 *
 * The inbox an operator can actually read (`GET /api/admin/feedback`) takes one `category` out of three and
 * one `message`. The contact form asks for much more than that, so the extra detail is written into the message
 * as plain labelled lines. Nothing here is sent anywhere; it only shapes what `submitFeedback` is given.
 */

export type HelpCategory = "gameplay" | "lounges" | "technical" | "account" | "safety" | "feedback" | "other";

/** What the server keeps of a message. It slices anything longer, silently, so the form measures against it. */
export const MAX_MESSAGE_LENGTH = 2000;

/** The topic cards are finer than the inbox's three buckets: problems are bugs, ideas are suggestions. */
const FEEDBACK_CATEGORY_BY_TOPIC: Readonly<Record<HelpCategory, FeedbackCategory>> = {
  gameplay: "bug",
  lounges: "bug",
  technical: "bug",
  account: "bug",
  feedback: "suggestion",
  safety: "other",
  other: "other",
};

export function feedbackCategoryFor(topic: HelpCategory): FeedbackCategory {
  return FEEDBACK_CATEGORY_BY_TOPIC[topic];
}

export interface ContactDetails {
  /** The topic card's title, e.g. "Game & Gameplay". */
  categoryTitle: string;
  /** The game's display name, or "" when the message is not about one. */
  game: string;
  issueType: string;
  summary: string;
  description: string;
  roomCode: string;
  matchId: string;
  /** The `datetime-local` value as typed, or "". */
  occurredAt: string;
}

/** One labelled line per detail that was actually given. */
function optionalLine(label: string, value: string): string[] {
  const trimmed = value.trim();
  return trimmed ? [`${label}: ${trimmed}`] : [];
}

export function buildContactMessage(details: ContactDetails): string {
  const lines = [
    `[Contact form] ${details.categoryTitle}: ${details.issueType}`,
    `Summary: ${details.summary.trim()}`,
    ...optionalLine("Game", details.game),
    ...optionalLine("Room", details.roomCode.toUpperCase()),
    ...optionalLine("Match ID", details.matchId.toUpperCase()),
    ...optionalLine("When", details.occurredAt),
    "---",
    details.description.trim(),
  ];
  return lines.join("\n").slice(0, MAX_MESSAGE_LENGTH);
}

/**
 * A short code the player can quote, taken from the id of the record the server really saved, so the team can
 * find the message from it. It is never made up on the client.
 */
export function referenceFromId(id: string): string {
  return `BHY-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}
