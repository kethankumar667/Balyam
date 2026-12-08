import { logger } from "../lib/logger.js";
import { readPostgrestConfig } from "../persistence/postgrest.js";
import { InMemoryFeedbackRepository } from "../persistence/InMemoryFeedbackRepository.js";
import { SupabaseFeedbackRepository } from "../persistence/SupabaseFeedbackRepository.js";
import type { FeedbackRepository } from "../persistence/FeedbackRepository.js";

/**
 * Choosing where the feedback / contact inbox lives, once, at boot. It follows `reviews/index.ts`:
 *
 *   service-role key present  ->  Supabase Postgres (durable)
 *   absent                    ->  memory, loudly
 *
 * It differs from reviews in ONE deliberate way: it never stops the server from starting. Reviews are public
 * content and refuse to boot without durability; this is an inbox, and a deploy that is missing the migration
 * (or whose database is briefly down) must not take every game offline over it. The failure is kept honest at the
 * point where it matters instead: with the table missing, `POST /api/support/feedback` answers 503 and the form
 * keeps what the player typed, so a message is never reported as sent when it was not. Because the database
 * repository is used even when the first ping fails, applying the migration later needs no restart.
 */

export interface FeedbackStoreStatus {
  kind: "memory" | "supabase";
  durable: boolean;
  reachable: boolean;
  /** For `/health`: fixed wording only, never a key, a URL or database detail. */
  detail: string;
}

let status: FeedbackStoreStatus = {
  kind: "memory",
  durable: false,
  reachable: true,
  detail: "not initialised",
};

/** For `/health` — never includes credentials. */
export function feedbackStoreStatus(): FeedbackStoreStatus {
  return { ...status };
}

function isProduction(): boolean {
  return (process.env.NODE_ENV ?? "").trim().toLowerCase() === "production";
}

export async function initialiseFeedbackStore(): Promise<{ store: FeedbackRepository; status: FeedbackStoreStatus }> {
  const config = readPostgrestConfig();

  if (!config) {
    const message =
      "The feedback inbox is IN MEMORY: SUPABASE_SERVICE_ROLE_KEY is not set, so every message is lost when this " +
      "process restarts or spins down.";
    if (isProduction()) logger.error({ message, module: "SUPPORT" });
    else logger.warn({ message: `${message} Fine for development.`, module: "SUPPORT" });

    status = {
      kind: "memory",
      durable: false,
      reachable: true,
      detail: "in memory: messages are lost when the server restarts (no database configured)",
    };
    return { store: new InMemoryFeedbackRepository(), status: feedbackStoreStatus() };
  }

  const store = new SupabaseFeedbackRepository(config);
  try {
    await store.ping();
    status = { kind: "supabase", durable: true, reachable: true, detail: "supabase postgres" };
    logger.info({ message: "The feedback inbox is durable (Supabase Postgres). Messages survive a restart.", module: "SUPPORT" });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    logger.error({
      message:
        `The feedback inbox database did not answer: ${reason}. Saving a message will answer 503 until it does. ` +
        "Check that supabase/migrations/20261201000000_feedback_inbox.sql has been applied. No restart is needed afterwards.",
      module: "SUPPORT",
    });
    status = {
      kind: "supabase",
      durable: true,
      reachable: false,
      detail: "database not answering: apply 20261201000000_feedback_inbox.sql",
    };
  }
  return { store, status: feedbackStoreStatus() };
}
