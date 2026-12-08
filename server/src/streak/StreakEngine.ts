/**
 * 30-Day Daily Login Streak Engine — Pure Domain Logic
 *
 * Implements the rolling claim window (a reward opens 24 hours after the previous
 * claim and a streak lapses 48 hours after it), streak progression,
 * anti-time-travel verification, shield protection, and 30-day grand cycle
 * rollover mechanics. Until 2026-12-01 the window was a UTC calendar day instead.
 */

import {
  STREAK_REWARDS_SCHEDULE,
  shieldsGrantedBy,
  type DailyStreakState,
  type StreakDayStatus,
  type StreakRewardItem,
  type StreakScheduledDay,
  type StreakClaimStatusCode,
} from "@shared/streak-types.js";

export interface StoredStreakRecord {
  playerId: string;
  currentStreak: number;
  longestStreak: number;
  cycleCount: number;
  lastClaimedDate: string | null; // YYYY-MM-DD UTC
  lastClaimedAt: number | null; // epoch ms
  shieldsRemaining: number;
  claimHistory: Array<{
    date: string;
    claimedAt: number;
    day: number;
    coins: number;
    cycle: number;
  }>;
}

/**
 * Returns UTC calendar date string in format YYYY-MM-DD.
 */
export function getUtcDateString(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Returns the epoch timestamp (ms) for the start of the current UTC day (00:00:00.000 UTC).
 */
export function getUtcMidnightEpoch(timestamp: number): number {
  const date = new Date(timestamp);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0);
}

/**
 * Returns the epoch timestamp (ms) for the start of the next UTC day (00:00:00.000 UTC).
 */
export function getNextUtcMidnightEpoch(timestamp: number): number {
  const date = new Date(timestamp);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1, 0, 0, 0, 0);
}

/**
 * Calculates calendar day difference between two UTC date strings (toDate - fromDate).
 * Example: '2026-09-08' to '2026-09-09' returns 1.
 */
export function getUtcDayDifference(fromDateStr: string, toDateStr: string): number {
  if (fromDateStr === toDateStr) return 0;
  const [fromY, fromM, fromD] = fromDateStr.split("-").map(Number);
  const [toY, toM, toD] = toDateStr.split("-").map(Number);

  const fromEpoch = Date.UTC(fromY, fromM - 1, fromD);
  const toEpoch = Date.UTC(toY, toM - 1, toD);

  const MS_PER_DAY = 86_400_000;
  return Math.round((toEpoch - fromEpoch) / MS_PER_DAY);
}

/**
 * A reward opens this long after the PREVIOUS CLAIM — not at a fixed clock time and not on a UTC date. Under the
 * old calendar rule the countdown ran to the next 00:00 UTC, so it showed anything from 0 to 24 hours depending on
 * when in the UTC day the claim happened (a claim at 02:12 UTC showed "Next reward in 21:48:07").
 */
export const CLAIM_INTERVAL_MS = 86_400_000;

/**
 * A claim made before this long after the previous one keeps the streak going; at or after it the streak has lapsed.
 * It is the old rule's window reshaped: the old deadline was always at most 48 hours after the last claim, so no
 * player's streak ends earlier than it would have.
 */
export const STREAK_LAPSE_MS = 2 * CLAIM_INTERVAL_MS;

/** Where "now" sits relative to the last claim. */
export type ClaimWindow =
  /** Nothing claimed yet, or the streak is at zero: day 1 is open. */
  | "first"
  /** Less than 24 hours since the last claim: nothing to claim yet. */
  | "locked"
  /** 24 to 48 hours since the last claim: claimable, and the streak continues. */
  | "open"
  /** 48 hours or more: claimable, but the streak has lapsed (a shield may save it). */
  | "lapsed"
  /** The clock is BEHIND the last claim: refused rather than guessed at. */
  | "clock_behind";

/** When the last claim happened. A record from before claim times were stored is read as the start of its UTC date. */
function lastClaimAnchor(record: StoredStreakRecord): number {
  if (record.lastClaimedAt !== null && record.lastClaimedAt !== undefined) return record.lastClaimedAt;
  const [year, month, day] = (record.lastClaimedDate as string).split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

/** The one place the claim rule lives; the evaluator and the state builder both read it, so they cannot disagree. */
export function classifyClaim(
  record: StoredStreakRecord | null,
  now: number,
): { window: ClaimWindow; anchor: number | null } {
  if (!record?.lastClaimedDate || record.currentStreak === 0) return { window: "first", anchor: null };
  const anchor = lastClaimAnchor(record);
  const elapsed = now - anchor;
  if (elapsed < 0) return { window: "clock_behind", anchor };
  if (elapsed < CLAIM_INTERVAL_MS) return { window: "locked", anchor };
  if (elapsed < STREAK_LAPSE_MS) return { window: "open", anchor };
  return { window: "lapsed", anchor };
}

export interface EvaluateClaimResult {
  canClaim: boolean;
  code: StreakClaimStatusCode;
  message: string;
  newStreak: number;
  claimedDay: number;
  reward: StreakRewardItem | null;
  coinsAwarded: number;
  cycleCompleted: boolean;
  newCycleCount: number;
  shieldUsed: boolean;
  newShieldsRemaining: number;
  newLongestStreak: number;
  newHistoryEntry?: {
    date: string;
    claimedAt: number;
    day: number;
    coins: number;
    cycle: number;
  };
}

/**
 * Evaluates whether a streak reward can be claimed at the given timestamp
 * and determines the resulting streak state, coin reward, and progression.
 */
export function evaluateStreakClaim(
  record: StoredStreakRecord | null,
  currentTimestamp: number,
): EvaluateClaimResult {
  const currentUtcDate = getUtcDateString(currentTimestamp);
  const currentStreak = record?.currentStreak ?? 0;
  const longestStreak = record?.longestStreak ?? 0;
  const cycleCount = record?.cycleCount ?? 0;
  const shieldsRemaining = record?.shieldsRemaining ?? 0;
  const lastClaimedDate = record?.lastClaimedDate ?? null;

  // Case 1: First claim ever
  if (!lastClaimedDate || currentStreak === 0) {
    const claimedDay = 1;
    const reward = STREAK_REWARDS_SCHEDULE[0];
    const newStreak = 1;
    const newLongestStreak = Math.max(longestStreak, 1);
    const newShieldsRemaining = shieldsRemaining + shieldsGrantedBy(reward);

    return {
      canClaim: true,
      code: "SUCCESS",
      message: "Day 1 streak claimed successfully!",
      newStreak,
      claimedDay,
      reward,
      coinsAwarded: reward.coins,
      cycleCompleted: false,
      newCycleCount: cycleCount,
      shieldUsed: false,
      newShieldsRemaining,
      newLongestStreak,
      newHistoryEntry: {
        date: currentUtcDate,
        claimedAt: currentTimestamp,
        day: claimedDay,
        coins: reward.coins,
        cycle: cycleCount,
      },
    };
  }

  // Case 2: how long ago was the last claim?
  const { window: claimWindow } = classifyClaim(record, currentTimestamp);

  // Less than 24 hours since the last claim
  if (claimWindow === "locked") {
    const currentDayInCycle = ((currentStreak - 1) % 30) + 1;
    const currentReward = STREAK_REWARDS_SCHEDULE[currentDayInCycle - 1];
    return {
      canClaim: false,
      code: "ALREADY_CLAIMED",
      message: "You have already claimed your streak reward. The next one opens 24 hours after your last claim.",
      newStreak: currentStreak,
      claimedDay: currentDayInCycle,
      reward: currentReward,
      coinsAwarded: 0,
      cycleCompleted: false,
      newCycleCount: cycleCount,
      shieldUsed: false,
      newShieldsRemaining: shieldsRemaining,
      newLongestStreak: longestStreak,
    };
  }

  // Anti-time-travel check: current timestamp is in the past relative to last claim
  if (claimWindow === "clock_behind") {
    return {
      canClaim: false,
      code: "TIME_TRAVEL_DETECTED",
      message: "Clock anomaly detected: Claim timestamp is prior to the last recorded claim.",
      newStreak: currentStreak,
      claimedDay: 1,
      reward: null,
      coinsAwarded: 0,
      cycleCompleted: false,
      newCycleCount: cycleCount,
      shieldUsed: false,
      newShieldsRemaining: shieldsRemaining,
      newLongestStreak: longestStreak,
    };
  }

  // Case 3: claimed 24 to 48 hours after the last claim, so the streak continues
  if (claimWindow === "open") {
    let newStreak: number;
    let cycleCompleted = false;
    let newCycleCount = cycleCount;

    if (currentStreak >= 30) {
      // Completed previous 30-day cycle, start fresh cycle on Day 1
      newStreak = 1;
      cycleCompleted = true;
      newCycleCount = cycleCount + 1;
    } else {
      newStreak = currentStreak + 1;
      if (newStreak === 30) {
        cycleCompleted = true;
      }
    }

    const claimedDay = ((newStreak - 1) % 30) + 1;
    const reward = STREAK_REWARDS_SCHEDULE[claimedDay - 1];
    const newLongestStreak = Math.max(longestStreak, newStreak);
    const newShieldsRemaining = shieldsRemaining + shieldsGrantedBy(reward);

    const code: StreakClaimStatusCode = cycleCompleted && newStreak === 30 ? "CYCLE_COMPLETED" : "SUCCESS";
    const message = cycleCompleted && newStreak === 30
      ? "Grand 30-Day Cycle Completed! Diamond Crown Chest unlocked!"
      : `Day ${claimedDay} streak claimed successfully!`;

    return {
      canClaim: true,
      code,
      message,
      newStreak,
      claimedDay,
      reward,
      coinsAwarded: reward.coins,
      cycleCompleted,
      newCycleCount,
      shieldUsed: false,
      newShieldsRemaining,
      newLongestStreak,
      newHistoryEntry: {
        date: currentUtcDate,
        claimedAt: currentTimestamp,
        day: claimedDay,
        coins: reward.coins,
        cycle: newCycleCount,
      },
    };
  }

  // Case 4: 48 hours or more since the last claim, so the streak has lapsed
  if (shieldsRemaining > 0) {
    // Streak Protection Shield saves the streak!
    const shieldUsed = true;
    const newShieldsRemaining = shieldsRemaining - 1;

    let newStreak: number;
    let cycleCompleted = false;
    let newCycleCount = cycleCount;

    if (currentStreak >= 30) {
      newStreak = 1;
      cycleCompleted = true;
      newCycleCount = cycleCount + 1;
    } else {
      newStreak = currentStreak + 1;
      if (newStreak === 30) {
        cycleCompleted = true;
      }
    }

    const claimedDay = ((newStreak - 1) % 30) + 1;
    const reward = STREAK_REWARDS_SCHEDULE[claimedDay - 1];
    const newLongestStreak = Math.max(longestStreak, newStreak);
    const finalShieldsRemaining = newShieldsRemaining + shieldsGrantedBy(reward);

    return {
      canClaim: true,
      code: "SUCCESS",
      message: `Streak saved by Streak Protection Shield! Day ${claimedDay} claimed.`,
      newStreak,
      claimedDay,
      reward,
      coinsAwarded: reward.coins,
      cycleCompleted,
      newCycleCount,
      shieldUsed,
      newShieldsRemaining: finalShieldsRemaining,
      newLongestStreak,
      newHistoryEntry: {
        date: currentUtcDate,
        claimedAt: currentTimestamp,
        day: claimedDay,
        coins: reward.coins,
        cycle: newCycleCount,
      },
    };
  }

  // Case 5: Missed day without shield -> Streak resets to Day 1
  const claimedDay = 1;
  const reward = STREAK_REWARDS_SCHEDULE[0];
  const newStreak = 1;
  const newLongestStreak = Math.max(longestStreak, 1);
  const newShieldsRemaining = shieldsRemaining + shieldsGrantedBy(reward);

  return {
    canClaim: true,
    code: "STREAK_RESET",
    message: "Streak was reset due to missed day(s). Starting fresh at Day 1!",
    newStreak,
    claimedDay,
    reward,
    coinsAwarded: reward.coins,
    cycleCompleted: false,
    newCycleCount: cycleCount,
    shieldUsed: false,
    newShieldsRemaining,
    newLongestStreak,
    newHistoryEntry: {
      date: currentUtcDate,
      claimedAt: currentTimestamp,
      day: claimedDay,
      coins: reward.coins,
      cycle: cycleCount,
    },
  };
}

/**
 * A member who registered today does not start their streak today: the first claim opens at
 * `firstClaimAt` (00:00 UTC tomorrow). Returns the state as the client should see it until then —
 * nothing claimable, every day locked — and leaves a state for anyone else untouched.
 */
export function holdFirstClaim(state: DailyStreakState, firstClaimAt: number): DailyStreakState {
  return {
    ...state,
    isClaimableToday: false,
    activeDayInCycle: 1,
    nextResetAt: firstClaimAt,
    claimDeadlineAt: null,
    firstClaimAt,
    schedule: state.schedule.map((day) => ({ ...day, status: "LOCKED" as const })),
  };
}

/**
 * Builds the complete 30-day scheduled view with individual status per day
 * for rendering on client mobile/desktop modal surfaces.
 */
export function buildStreakState(
  record: StoredStreakRecord | null,
  currentTimestamp: number,
): DailyStreakState {
  const currentUtcDate = getUtcDateString(currentTimestamp);
  const currentStreak = record?.currentStreak ?? 0;
  const longestStreak = record?.longestStreak ?? 0;
  const cycleCount = record?.cycleCount ?? 0;
  const lastClaimedDate = record?.lastClaimedDate ?? null;
  const lastClaimedAt = record?.lastClaimedAt ?? null;
  const shieldsRemaining = record?.shieldsRemaining ?? 0;
  const history = (record?.claimHistory ?? []).map((h) => h.date);

  let isClaimableToday = false;
  let activeDayInCycle = 1;
  // With nothing locked and nothing to lose there is no moment worth counting to, so "a day from now" stands in.
  let nextResetAt = currentTimestamp + CLAIM_INTERVAL_MS;
  let claimDeadlineAt: number | null = null;

  const { window: claimWindow, anchor } = classifyClaim(record, currentTimestamp);
  if (claimWindow === "first") {
    isClaimableToday = true;
    activeDayInCycle = 1;
  } else if (claimWindow === "locked" || claimWindow === "clock_behind") {
    // Claimed within the last 24 hours: the countdown runs to exactly 24 hours after that claim.
    isClaimableToday = false;
    activeDayInCycle = ((currentStreak - 1) % 30) + 1;
    nextResetAt = (anchor as number) + CLAIM_INTERVAL_MS;
  } else if (claimWindow === "open") {
    // 24 to 48 hours since the last claim: the reward is waiting, and the streak lapses at 48.
    isClaimableToday = true;
    activeDayInCycle = currentStreak >= 30 ? 1 : currentStreak + 1;
    claimDeadlineAt = (anchor as number) + STREAK_LAPSE_MS;
    nextResetAt = claimDeadlineAt;
  } else {
    // Lapsed: if there is a shield the streak continues, otherwise it starts again at 1.
    isClaimableToday = true;
    activeDayInCycle = shieldsRemaining > 0
      ? (currentStreak >= 30 ? 1 : currentStreak + 1)
      : 1;
  }

  // Construct 30-day schedule statuses
  const schedule: StreakScheduledDay[] = STREAK_REWARDS_SCHEDULE.map((item) => {
    let status: StreakDayStatus;

    if (isClaimableToday) {
      if (item.day < activeDayInCycle) {
        status = "CLAIMED";
      } else if (item.day === activeDayInCycle) {
        status = "CLAIMABLE";
      } else {
        status = "LOCKED";
      }
    } else {
      // Already claimed today
      if (item.day <= activeDayInCycle) {
        status = "CLAIMED";
      } else {
        status = "LOCKED";
      }
    }

    return {
      ...item,
      status,
    };
  });

  return {
    playerId: record?.playerId ?? "",
    currentStreak,
    longestStreak,
    cycleCount,
    lastClaimedDate,
    lastClaimedAt,
    isClaimableToday,
    todayUtcDate: currentUtcDate,
    activeDayInCycle,
    nextResetAt,
    claimDeadlineAt,
    serverNow: currentTimestamp,
    shieldsRemaining,
    history,
    schedule,
  };
}
