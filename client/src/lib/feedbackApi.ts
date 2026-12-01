import { apiFetch, peekPlayerCredential } from "./playerIdentity";
import { operationalFetch } from "./operationalApi";
import { getApiBaseUrl } from "./socket";

/**
 * Typed client for `POST /api/support/feedback` — the general "Leave us
 * Feedback" form, which the contact page also files into. The server doesn't
 * require an identity for this route, so a caller who already has one is
 * attributed through `apiFetch` (`req.player`), and a caller who has none sends
 * the request bare.
 *
 * It must NOT go through `apiFetch` for the second kind of caller: `apiFetch`
 * creates a guest — a database row and welcome coins — for any write from
 * someone with no identity, and asking for help is not a reason to make one.
 */

export type FeedbackCategory = "bug" | "suggestion" | "other";

export class FeedbackClientError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "FeedbackClientError";
    this.status = status;
  }
}

export interface SubmitFeedbackInput {
  category: FeedbackCategory;
  message: string;
  email?: string;
}

/** POST /api/support/feedback. */
export async function submitFeedback(input: SubmitFeedbackInput): Promise<{ id: string }> {
  const path = "/api/support/feedback";
  const body = JSON.stringify(input);
  const res = peekPlayerCredential()
    ? await apiFetch(path, { method: "POST", body })
    : await fetch(`${getApiBaseUrl()}${path}`, {
        method: "POST",
        body,
        headers: { "Content-Type": "application/json" },
      });
  if (!res.ok) {
    let message = `Request failed with status ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      /* non-json error body */
    }
    throw new FeedbackClientError(res.status, message);
  }
  return (await res.json()) as { id: string };
}

export interface FeedbackSubmissionRecord {
  id: string;
  category: FeedbackCategory;
  message: string;
  email: string | null;
  submitterId: string | null;
  createdAt: number;
}

/** GET /api/admin/feedback — read-only inbox, operational credentials required. Built on `operationalFetch`, like `reviewsApi.ts`'s admin functions. */
export async function adminListFeedback(): Promise<{ submissions: FeedbackSubmissionRecord[] }> {
  return operationalFetch("/api/admin/feedback");
}
