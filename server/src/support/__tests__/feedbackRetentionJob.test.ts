import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { startFeedbackRetentionJob, FEEDBACK_RETENTION_DAYS, feedbackRetentionDaysFromEnv } from "../FeedbackRetentionJob.js";
import type { FeedbackRepository } from "../../persistence/FeedbackRepository.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const fakeStore = (purge: (days: number) => Promise<number>) => {
  const purgeOlderThan = vi.fn(purge);
  return { store: { purgeOlderThan } as unknown as FeedbackRepository, purgeOlderThan };
};

describe("feedback retention job", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps messages for one year by default", () => {
    expect(FEEDBACK_RETENTION_DAYS).toBe(365);
  });

  it("does nothing until the initial delay has passed, then sweeps with the one-year window", async () => {
    const { store, purgeOlderThan } = fakeStore(async () => 0);
    const stop = startFeedbackRetentionJob(store, { initialDelayMs: 1000 });

    await vi.advanceTimersByTimeAsync(999);
    expect(purgeOlderThan).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(purgeOlderThan).toHaveBeenCalledTimes(1);
    expect(purgeOlderThan).toHaveBeenCalledWith(365);
    stop();
  });

  it("uses the window it is given", async () => {
    const { store, purgeOlderThan } = fakeStore(async () => 0);
    const stop = startFeedbackRetentionJob(store, { initialDelayMs: 10, retentionDays: 90 });
    await vi.advanceTimersByTimeAsync(10);
    expect(purgeOlderThan).toHaveBeenCalledWith(90);
    stop();
  });

  it("then sweeps once a day", async () => {
    const { store, purgeOlderThan } = fakeStore(async () => 0);
    const stop = startFeedbackRetentionJob(store, { initialDelayMs: 1000 });

    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(DAY_MS);
    await vi.advanceTimersByTimeAsync(DAY_MS);

    expect(purgeOlderThan.mock.calls.length).toBeGreaterThanOrEqual(3);
    stop();
  });

  it("survives a failed sweep and tries again at the next run", async () => {
    let calls = 0;
    const { store, purgeOlderThan } = fakeStore(async () => {
      calls += 1;
      if (calls === 1) throw new Error("database unreachable");
      return 3;
    });
    const stop = startFeedbackRetentionJob(store, { initialDelayMs: 100, intervalMs: 1000 });

    await vi.advanceTimersByTimeAsync(100);
    await vi.advanceTimersByTimeAsync(1000);

    expect(purgeOlderThan).toHaveBeenCalledTimes(2);
    stop();
  });

  it("never runs two sweeps at once", async () => {
    let release: () => void = () => undefined;
    const { store, purgeOlderThan } = fakeStore(() => new Promise<number>((resolve) => { release = () => resolve(0); }));
    const stop = startFeedbackRetentionJob(store, { initialDelayMs: 100, intervalMs: 200 });

    await vi.advanceTimersByTimeAsync(100);
    await vi.advanceTimersByTimeAsync(600);
    expect(purgeOlderThan).toHaveBeenCalledTimes(1);

    release();
    stop();
  });

  it("stops when asked", async () => {
    const { store, purgeOlderThan } = fakeStore(async () => 0);
    const stop = startFeedbackRetentionJob(store, { initialDelayMs: 100, intervalMs: 200 });
    stop();

    await vi.advanceTimersByTimeAsync(1000);
    expect(purgeOlderThan).not.toHaveBeenCalled();
  });
});

describe("feedbackRetentionDaysFromEnv", () => {
  it("is a year when nothing is set", () => {
    expect(feedbackRetentionDaysFromEnv(undefined)).toBe(365);
    expect(feedbackRetentionDaysFromEnv("")).toBe(365);
  });

  it("takes a whole number of days", () => {
    expect(feedbackRetentionDaysFromEnv("90")).toBe(90);
    expect(feedbackRetentionDaysFromEnv(" 30 ")).toBe(30);
  });

  it("falls back to a year, rather than deleting everything, for a value that makes no sense", () => {
    for (const bad of ["0", "-5", "abc", "1.5", "NaN", "Infinity"]) {
      expect(feedbackRetentionDaysFromEnv(bad), bad).toBe(365);
    }
  });
});
