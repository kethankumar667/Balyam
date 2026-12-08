import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as playerIdentity from "../../lib/playerIdentity";
import * as useEconomy from "../../hooks/useEconomy";
import { formatTimeRemaining, useStreakStore } from "../streakStore";
import {
  STREAK_REWARDS_SCHEDULE,
  type DailyStreakClaimResult,
  type DailyStreakState,
} from "@shared/streak-types";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** What the server's clock says, in these tests. */
const SERVER_NOW = Date.UTC(2026, 10, 30, 12, 0, 0);

function streakState(overrides: Partial<DailyStreakState> = {}): DailyStreakState {
  return {
    playerId: "p1",
    currentStreak: 2,
    longestStreak: 2,
    cycleCount: 0,
    lastClaimedDate: "2026-11-30",
    lastClaimedAt: SERVER_NOW,
    isClaimableToday: false,
    todayUtcDate: "2026-11-30",
    activeDayInCycle: 2,
    nextResetAt: SERVER_NOW + DAY,
    claimDeadlineAt: null,
    serverNow: SERVER_NOW,
    shieldsRemaining: 0,
    history: [],
    schedule: STREAK_REWARDS_SCHEDULE.map((item) => ({ ...item, status: item.day <= 2 ? "CLAIMED" : "LOCKED" })),
    ...overrides,
  };
}

const spyOnApiJson = () => vi.spyOn(playerIdentity, "apiJson");

describe("formatTimeRemaining", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts to the target on the device's own clock when no correction is given", () => {
    expect(formatTimeRemaining(2 * HOUR)).toBe("02:00:00");
  });

  it("applies the correction, so a device clock that is out still reads the server's countdown", () => {
    // The server is 10 minutes ahead of this device: 2 hours on the server's clock is 1h50m on the device's.
    expect(formatTimeRemaining(2 * HOUR, 10 * MINUTE)).toBe("01:50:00");
  });

  it("never goes below zero", () => {
    expect(formatTimeRemaining(-5 * HOUR)).toBe("00:00:00");
  });
});

describe("the daily streak countdown", () => {
  let apiJson: ReturnType<typeof spyOnApiJson>;

  beforeEach(() => {
    vi.useFakeTimers();
    useStreakStore.getState().resetTransientState();
    vi.spyOn(useEconomy, "refreshCurrentWallet").mockResolvedValue();
    apiJson = spyOnApiJson();
  });

  afterEach(() => {
    useStreakStore.getState().resetTransientState();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("shows a full 24:00:00 right after a claim even when the phone's clock is 10 minutes fast", async () => {
    vi.setSystemTime(SERVER_NOW + 10 * MINUTE); // the phone
    apiJson.mockResolvedValue(streakState()); // the server says it is SERVER_NOW

    await useStreakStore.getState().fetchStreak();

    expect(useStreakStore.getState().timeUntilReset).toBe("24:00:00");
  });

  it("shows a full 24:00:00 when the phone's clock is an hour slow", async () => {
    vi.setSystemTime(SERVER_NOW - HOUR);
    apiJson.mockResolvedValue(streakState());

    await useStreakStore.getState().fetchStreak();

    expect(useStreakStore.getState().timeUntilReset).toBe("24:00:00");
  });

  it("keeps counting down correctly as the phone's own clock moves on", async () => {
    vi.setSystemTime(SERVER_NOW + 10 * MINUTE);
    apiJson.mockResolvedValue(streakState());
    await useStreakStore.getState().fetchStreak();

    vi.advanceTimersByTime(3 * HOUR);
    useStreakStore.getState().updateTimeRemaining();

    expect(useStreakStore.getState().timeUntilReset).toBe("21:00:00");
  });

  it("falls back to the device clock when the server sent no time, as an older server would", async () => {
    vi.setSystemTime(SERVER_NOW);
    apiJson.mockResolvedValue(streakState({ serverNow: undefined, nextResetAt: SERVER_NOW + 5 * HOUR }));

    await useStreakStore.getState().fetchStreak();

    expect(useStreakStore.getState().timeUntilReset).toBe("05:00:00");
  });

  it("takes the correction from a claim's own answer too", async () => {
    vi.setSystemTime(SERVER_NOW + 10 * MINUTE);
    useStreakStore.setState({ state: streakState({ isClaimableToday: true }) });
    const claimed: DailyStreakClaimResult = {
      success: true,
      code: "SUCCESS",
      message: "ok",
      claimedDay: 3,
      reward: null,
      coinsAwarded: 150,
      newStreak: 3,
      cycleCompleted: false,
      cycleCount: 0,
      shieldUsed: false,
      walletBalance: "0",
      updatedState: streakState({ currentStreak: 3 }),
    };
    apiJson.mockResolvedValue(claimed);

    await useStreakStore.getState().claimToday();

    expect(useStreakStore.getState().timeUntilReset).toBe("24:00:00");
  });
});

describe("when the countdown reaches zero", () => {
  let apiJson: ReturnType<typeof spyOnApiJson>;
  const loadingFlags: boolean[] = [];
  let unsubscribe: () => void = () => {};

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(SERVER_NOW);
    useStreakStore.getState().resetTransientState();
    vi.spyOn(useEconomy, "refreshCurrentWallet").mockResolvedValue();
    apiJson = spyOnApiJson();
    loadingFlags.length = 0;
    unsubscribe = useStreakStore.subscribe((s) => loadingFlags.push(s.isLoading));
  });

  afterEach(() => {
    unsubscribe();
    useStreakStore.getState().resetTransientState();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("asks the server again, so the card flips to claimable without a reload", async () => {
    useStreakStore.setState({ state: streakState({ nextResetAt: SERVER_NOW + 2_000 }) });
    const open = streakState({ isClaimableToday: true, nextResetAt: SERVER_NOW + 30 * HOUR, serverNow: SERVER_NOW + 3_000 });
    apiJson.mockResolvedValue(open);

    vi.advanceTimersByTime(3_000);
    useStreakStore.getState().updateTimeRemaining();
    await vi.advanceTimersByTimeAsync(0);

    expect(apiJson).toHaveBeenCalledTimes(1);
    expect(apiJson.mock.calls[0]![0]).toBe("/api/streak");
    expect(useStreakStore.getState().state?.isClaimableToday).toBe(true);
  });

  it("refreshes quietly, without flashing the loading state over a card the player is looking at", async () => {
    useStreakStore.setState({ state: streakState({ nextResetAt: SERVER_NOW + 1_000 }) });
    apiJson.mockResolvedValue(streakState({ isClaimableToday: true, nextResetAt: SERVER_NOW + 30 * HOUR }));

    vi.advanceTimersByTime(2_000);
    useStreakStore.getState().updateTimeRemaining();
    await vi.advanceTimersByTimeAsync(0);

    expect(loadingFlags).not.toContain(true);
  });

  it("asks once, not once a second, while the answer is on its way", async () => {
    useStreakStore.setState({ state: streakState({ nextResetAt: SERVER_NOW + 1_000 }) });
    apiJson.mockImplementation(() => new Promise(() => {})); // never answers

    vi.advanceTimersByTime(2_000);
    for (let i = 0; i < 5; i += 1) {
      useStreakStore.getState().updateTimeRemaining();
      vi.advanceTimersByTime(1_000);
    }

    expect(apiJson).toHaveBeenCalledTimes(1);
  });

  it("does not ask while there is still time on the clock", async () => {
    useStreakStore.setState({ state: streakState({ nextResetAt: SERVER_NOW + HOUR }) });

    useStreakStore.getState().updateTimeRemaining();
    vi.advanceTimersByTime(30 * MINUTE);
    useStreakStore.getState().updateTimeRemaining();

    expect(apiJson).not.toHaveBeenCalled();
  });

  it("does not ask when there is no state to refresh", () => {
    useStreakStore.getState().updateTimeRemaining();
    expect(apiJson).not.toHaveBeenCalled();
  });
});
