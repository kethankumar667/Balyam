import { PostgrestClient, PostgrestError, type PostgrestConfig } from "./postgrest.js";
import {
  FeedbackStoreError,
  type FeedbackCategory,
  type FeedbackRecord,
  type FeedbackRepository,
  type NewFeedback,
} from "./FeedbackRepository.js";

/**
 * `FeedbackRepository`, in Supabase Postgres (`public.feedback_submissions`,
 * `supabase/migrations/20261201000000_feedback_inbox.sql`).
 *
 * Every failure becomes a `FeedbackStoreError`. That includes the table being absent because the migration has
 * not been applied yet: saving then fails, the route answers 503, and the form keeps the player's text. The one
 * thing this must never do is report a message as saved when it was not.
 */

interface FeedbackRow {
  id: string;
  category: FeedbackCategory;
  message: string;
  email: string | null;
  submitter_id: string | null;
  created_at: string;
}

const TABLE = "feedback_submissions";
const COLUMNS = "id,category,message,email,submitter_id,created_at";
/** One request never asks for more than this, whatever the caller wants. */
const MAX_LIST = 1_000;
/** The sender's identity row is not there (a credential for a player the database has not provisioned yet). */
const MISSING_SUBMITTER = /feedback_submissions_submitter_id_fkey|"code":"23503"/;

function toRecord(row: FeedbackRow): FeedbackRecord {
  const createdAt = Date.parse(row.created_at);
  return {
    id: row.id,
    category: row.category,
    message: row.message,
    email: row.email,
    submitterId: row.submitter_id,
    createdAt: Number.isFinite(createdAt) ? createdAt : 0,
  };
}

export class SupabaseFeedbackRepository implements FeedbackRepository {
  readonly kind = "supabase" as const;
  private readonly db: PostgrestClient;

  constructor(config: PostgrestConfig) {
    this.db = new PostgrestClient(config);
  }

  private mapError(err: unknown): FeedbackStoreError {
    if (err instanceof FeedbackStoreError) return err;
    return new FeedbackStoreError(err instanceof Error ? err.message : String(err));
  }

  private async insertRow(row: Record<string, unknown>): Promise<FeedbackRow> {
    const inserted = await this.db.insert<FeedbackRow>(TABLE, [row]);
    const first = inserted[0];
    if (!first) throw new FeedbackStoreError("Insert into feedback_submissions returned no row");
    return first;
  }

  async add(input: NewFeedback): Promise<FeedbackRecord> {
    const base = { category: input.category, message: input.message, email: input.email };
    try {
      return toRecord(await this.insertRow({ ...base, submitter_id: input.submitterId }));
    } catch (err) {
      // A message is worth more than its attribution: if only the link to the sender is what the database
      // refused, keep the message without it instead of losing it.
      if (input.submitterId !== null && err instanceof PostgrestError && MISSING_SUBMITTER.test(err.message)) {
        try {
          return toRecord(await this.insertRow({ ...base, submitter_id: null }));
        } catch (second) {
          throw this.mapError(second);
        }
      }
      throw this.mapError(err);
    }
  }

  async list(limit: number): Promise<FeedbackRecord[]> {
    const capped = Math.min(MAX_LIST, Math.max(1, Math.floor(limit)));
    try {
      const rows = await this.db.select<FeedbackRow>(TABLE, `select=${COLUMNS}&order=created_at.desc&limit=${capped}`);
      return rows.map(toRecord);
    } catch (err) {
      throw this.mapError(err);
    }
  }

  async purgeOlderThan(retentionDays: number): Promise<number> {
    try {
      const removed = await this.db.rpc<number>("prune_expired_feedback", { p_retention_days: retentionDays });
      return Number(removed) || 0;
    } catch (err) {
      throw this.mapError(err);
    }
  }

  async ping(): Promise<void> {
    try {
      await this.db.select(TABLE, "select=id&limit=1");
    } catch (err) {
      throw this.mapError(err);
    }
  }
}
