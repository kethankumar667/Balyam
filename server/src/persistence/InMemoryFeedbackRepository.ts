import { randomUUID } from "node:crypto";
import type { FeedbackRecord, FeedbackRepository, NewFeedback } from "./FeedbackRepository.js";

const DAY_MS = 86_400_000;

/**
 * Defense-in-depth cap, as the old module-level array had: an anonymous caller must not be able to grow process
 * memory without bound. Oldest messages are dropped first. Nothing here survives a restart, which is exactly why
 * production uses `SupabaseFeedbackRepository` instead.
 */
const DEFAULT_MAX_RECORDS = 5_000;

export interface InMemoryFeedbackOptions {
  now?: () => number;
  maxRecords?: number;
}

export class InMemoryFeedbackRepository implements FeedbackRepository {
  readonly kind = "memory" as const;
  /** Oldest first, so the newest is last. */
  private records: FeedbackRecord[] = [];
  private readonly now: () => number;
  private readonly maxRecords: number;

  constructor(options: InMemoryFeedbackOptions = {}) {
    this.now = options.now ?? Date.now;
    this.maxRecords = options.maxRecords ?? DEFAULT_MAX_RECORDS;
  }

  async add(input: NewFeedback): Promise<FeedbackRecord> {
    const record: FeedbackRecord = { ...input, id: randomUUID(), createdAt: this.now() };
    this.records = [...this.records, record].slice(-this.maxRecords);
    return record;
  }

  async list(limit: number): Promise<FeedbackRecord[]> {
    return [...this.records].reverse().slice(0, Math.max(0, limit));
  }

  async purgeOlderThan(retentionDays: number): Promise<number> {
    const cutoff = this.now() - retentionDays * DAY_MS;
    const kept = this.records.filter((record) => record.createdAt >= cutoff);
    const removed = this.records.length - kept.length;
    this.records = kept;
    return removed;
  }

  async ping(): Promise<void> {
    // Nothing to reach.
  }
}
