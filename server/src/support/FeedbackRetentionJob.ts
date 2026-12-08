import { logger } from "../lib/logger.js";
import type { FeedbackRepository } from "../persistence/FeedbackRepository.js";

/** Feedback and contact messages hold an email address and free text, so they are kept this long, then removed. */
export const FEEDBACK_RETENTION_DAYS = 365;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Let the server finish booting (and any deploy churn settle) before the first sweep. */
const DEFAULT_INITIAL_DELAY_MS = 2 * 60 * 1000;

/**
 * `FEEDBACK_RETENTION_DAYS` from the environment, as a whole number of days.
 *
 * Anything that is not a positive whole number falls back to a year. The fallback is the SAFE direction on
 * purpose: a typo must never read as "keep nothing", because the sweep deletes for good.
 */
export function feedbackRetentionDaysFromEnv(raw: string | undefined): number {
  const text = (raw ?? "").trim();
  if (!/^\d+$/.test(text)) return FEEDBACK_RETENTION_DAYS;
  const days = Number(text);
  return Number.isSafeInteger(days) && days >= 1 ? days : FEEDBACK_RETENTION_DAYS;
}

export interface FeedbackRetentionJobOptions {
  retentionDays?: number;
  intervalMs?: number;
  initialDelayMs?: number;
}

/**
 * Removes feedback older than the retention window, once a day. The database function deletes everything past the
 * window rather than "one day's worth", so a sweep that was missed (server asleep, deploy, outage) is caught up by
 * the next one, and it is safe to run from several server instances at once. A failed run is simply retried
 * tomorrow: it never throws into the process. Returns a function that stops the job.
 */
export function startFeedbackRetentionJob(
  store: FeedbackRepository,
  options: FeedbackRetentionJobOptions = {},
): () => void {
  const retentionDays = options.retentionDays ?? FEEDBACK_RETENTION_DAYS;
  const intervalMs = options.intervalMs ?? DAY_MS;
  const initialDelayMs = options.initialDelayMs ?? DEFAULT_INITIAL_DELAY_MS;

  let running = false;

  const sweep = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      const removed = await store.purgeOlderThan(retentionDays);
      if (removed > 0) {
        logger.info({
          message: `[SUPPORT] Retention removed ${removed} feedback message(s) older than ${retentionDays} days.`,
          module: "SUPPORT",
        });
      }
    } catch (err) {
      logger.warn({
        message: `[SUPPORT] Feedback retention sweep failed; will retry at the next run: ${err instanceof Error ? err.message : String(err)}`,
        module: "SUPPORT",
      });
    } finally {
      running = false;
    }
  };

  const first = setTimeout(() => void sweep(), initialDelayMs);
  const recurring = setInterval(() => void sweep(), intervalMs);
  first.unref();
  recurring.unref();

  return () => {
    clearTimeout(first);
    clearInterval(recurring);
  };
}
