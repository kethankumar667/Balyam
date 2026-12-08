import { describe, it, expect } from "vitest";
import {
  getUtcDateString,
  getUtcMidnightEpoch,
  getNextUtcMidnightEpoch,
  getUtcDayDifference,
  evaluateStreakClaim,
  buildStreakState,
  type StoredStreakRecord,
} from "../StreakEngine.js";
import { StreakService } from "../StreakService.js";
import { STREAK_REWARDS_SCHEDULE, shieldsGrantedBy } from "@shared/streak-types.js";
import { InMemoryEconomyRepository } from "../../persistence/InMemoryEconomyRepository.js";
import { EconomyService } from "../../economy/EconomyService.js";
import { RewardGateway, VESTING_MS } from "../../rewards/RewardGateway.js";
import { InMemoryRewardRepository } from "../../rewards/InMemoryRewardRepository.js";
import { RiskService } from "../../rewards/RiskService.js";
import { TrustService } from "../../rewards/TrustService.js";

describe("StreakEngine — UTC Date & Calendar Math", () => {
  it("formats timestamps to UTC YYYY-MM-DD correctly", () => {
    // 2026-09-09 10:30:00 UTC
    const ts = Date.UTC(2026, 8, 9, 10, 30, 0);
    expect(getUtcDateString(ts)).toBe("2026-09-09");

    // Boundary right before UTC midnight: 23:59:59
    const tsLate = Date.UTC(2026, 11, 31, 23, 59, 59);
    expect(getUtcDateString(tsLate)).toBe("2026-12-31");

    // 1 second later: 00:00:00 next year
    const tsNewYear = Date.UTC(2027, 0, 1, 0, 0, 0);
    expect(getUtcDateString(tsNewYear)).toBe("2027-01-01");
  });

  it("calculates next UTC midnight epoch accurately", () => {
    const ts = Date.UTC(2026, 8, 9, 14, 0, 0);
    const nextMidnight = getNextUtcMidnightEpoch(ts);
    const expected = Date.UTC(2026, 8, 10, 0, 0, 0);
    expect(nextMidnight).toBe(expected);
  });

  it("calculates UTC calendar day difference correctly", () => {
    expect(getUtcDayDifference("2026-09-09", "2026-09-09")).toBe(0);
    expect(getUtcDayDifference("2026-09-08", "2026-09-09")).toBe(1);
    expect(getUtcDayDifference("2026-09-01", "2026-09-09")).toBe(8);
    expect(getUtcDayDifference("2026-09-10", "2026-09-09")).toBe(-1);
    // Month rollover
    expect(getUtcDayDifference("2026-08-31", "2026-09-01")).toBe(1);
  });
});

describe("StreakEngine — Progression & Evaluation", () => {
  const day1Ts = Date.UTC(2026, 8, 1, 10, 0, 0);
  const day2Ts = Date.UTC(2026, 8, 2, 12, 0, 0);
  // 25 hours after day 2's claim: a reward opens 24 hours after the last one, not at the next UTC midnight.
  const day3Ts = Date.UTC(2026, 8, 3, 13, 0, 0);
  const day5Ts = Date.UTC(2026, 8, 5, 8, 0, 0);

  it("handles the first claim ever (Day 1)", () => {
    const result = evaluateStreakClaim(null, day1Ts);

    expect(result.canClaim).toBe(true);
    expect(result.code).toBe("SUCCESS");
    expect(result.claimedDay).toBe(1);
    expect(result.newStreak).toBe(1);
    expect(result.coinsAwarded).toBe(100);
    expect(result.reward?.coins).toBe(100);
    expect(result.cycleCompleted).toBe(false);
  });

  it("handles consecutive claims across multiple days", () => {
    // Record after Day 1
    const recordDay1: StoredStreakRecord = {
      playerId: "p1",
      currentStreak: 1,
      longestStreak: 1,
      cycleCount: 0,
      lastClaimedDate: "2026-09-01",
      lastClaimedAt: day1Ts,
      shieldsRemaining: 0,
      claimHistory: [],
    };

    const resDay2 = evaluateStreakClaim(recordDay1, day2Ts);
    expect(resDay2.canClaim).toBe(true);
    expect(resDay2.code).toBe("SUCCESS");
    expect(resDay2.claimedDay).toBe(2);
    expect(resDay2.newStreak).toBe(2);
    expect(resDay2.coinsAwarded).toBe(120);

    // Record after Day 2
    const recordDay2: StoredStreakRecord = {
      ...recordDay1,
      currentStreak: 2,
      longestStreak: 2,
      lastClaimedDate: "2026-09-02",
      lastClaimedAt: day2Ts,
    };

    const resDay3 = evaluateStreakClaim(recordDay2, day3Ts);
    expect(resDay3.canClaim).toBe(true);
    expect(resDay3.claimedDay).toBe(3);
    expect(resDay3.newStreak).toBe(3);
    expect(resDay3.coinsAwarded).toBe(150);
  });

  it("rejects same-day duplicate claims idempotently", () => {
    const record: StoredStreakRecord = {
      playerId: "p1",
      currentStreak: 5,
      longestStreak: 5,
      cycleCount: 0,
      lastClaimedDate: "2026-09-01",
      lastClaimedAt: day1Ts,
      shieldsRemaining: 0,
      claimHistory: [],
    };

    // Attempt to claim again on the exact same UTC date (even later that day)
    const duplicateTs = Date.UTC(2026, 8, 1, 18, 0, 0);
    const result = evaluateStreakClaim(record, duplicateTs);

    expect(result.canClaim).toBe(false);
    expect(result.code).toBe("ALREADY_CLAIMED");
    expect(result.coinsAwarded).toBe(0);
    expect(result.newStreak).toBe(5);
  });

  it("detects clock anomaly / time-travel backwards", () => {
    const record: StoredStreakRecord = {
      playerId: "p1",
      currentStreak: 5,
      longestStreak: 5,
      cycleCount: 0,
      lastClaimedDate: "2026-09-05",
      lastClaimedAt: day5Ts,
      shieldsRemaining: 0,
      claimHistory: [],
    };

    // Earlier timestamp
    const result = evaluateStreakClaim(record, day1Ts);
    expect(result.canClaim).toBe(false);
    expect(result.code).toBe("TIME_TRAVEL_DETECTED");
  });

  it("resets streak to Day 1 when days are missed with 0 shields", () => {
    const record: StoredStreakRecord = {
      playerId: "p1",
      currentStreak: 5,
      longestStreak: 5,
      cycleCount: 0,
      lastClaimedDate: "2026-09-01",
      lastClaimedAt: day1Ts,
      shieldsRemaining: 0,
      claimHistory: [],
    };

    // Check in on Day 5 (missed Days 2, 3, 4)
    const result = evaluateStreakClaim(record, day5Ts);

    expect(result.canClaim).toBe(true);
    expect(result.code).toBe("STREAK_RESET");
    expect(result.claimedDay).toBe(1);
    expect(result.newStreak).toBe(1);
    expect(result.coinsAwarded).toBe(100);
    expect(result.shieldUsed).toBe(false);
  });

  it("protects and preserves streak when a shield is available", () => {
    const record: StoredStreakRecord = {
      playerId: "p1",
      currentStreak: 6,
      longestStreak: 6,
      cycleCount: 0,
      lastClaimedDate: "2026-09-01",
      lastClaimedAt: day1Ts,
      shieldsRemaining: 1, // Has 1 shield
      claimHistory: [],
    };

    // Check in on Day 5 (missed days)
    const result = evaluateStreakClaim(record, day5Ts);

    expect(result.canClaim).toBe(true);
    expect(result.code).toBe("SUCCESS");
    expect(result.shieldUsed).toBe(true);
    expect(result.newShieldsRemaining).toBe(0);
    expect(result.claimedDay).toBe(7); // Successfully stepped into Day 7!
    expect(result.newStreak).toBe(7);
    expect(result.coinsAwarded).toBe(1000); // Day 7 Bronze Chest
    expect(result.reward?.milestoneChest).toBe("bronze");
    expect(result.reward?.specialRewardTitle).toBe("Early Bird");
  });

  it("awards milestone chests correctly on Days 7, 14, 21, and 30", () => {
    // Day 7: Bronze Chest
    const day7Reward = STREAK_REWARDS_SCHEDULE[6];
    expect(day7Reward.day).toBe(7);
    expect(day7Reward.coins).toBe(1000);
    expect(day7Reward.milestoneChest).toBe("bronze");

    // Day 14: Silver Chest
    const day14Reward = STREAK_REWARDS_SCHEDULE[13];
    expect(day14Reward.day).toBe(14);
    expect(day14Reward.coins).toBe(2500);
    expect(day14Reward.milestoneChest).toBe("silver");

    // Day 21: Gold Chest
    const day21Reward = STREAK_REWARDS_SCHEDULE[20];
    expect(day21Reward.day).toBe(21);
    expect(day21Reward.coins).toBe(5000);
    expect(day21Reward.milestoneChest).toBe("gold");

    // Day 30: Diamond Crown Chest
    const day30Reward = STREAK_REWARDS_SCHEDULE[29];
    expect(day30Reward.day).toBe(30);
    expect(day30Reward.coins).toBe(10000);
    expect(day30Reward.milestoneChest).toBe("diamond");
    expect(day30Reward.specialRewardType).toBe("badge");
  });

  it("handles Day 30 completion and cycle rollover", () => {
    const recordDay29: StoredStreakRecord = {
      playerId: "p1",
      currentStreak: 29,
      longestStreak: 29,
      cycleCount: 0,
      lastClaimedDate: "2026-09-29",
      lastClaimedAt: Date.UTC(2026, 8, 29, 12, 0, 0),
      shieldsRemaining: 0,
      claimHistory: [],
    };

    // Claim Day 30
    const day30Ts = Date.UTC(2026, 8, 30, 12, 0, 0);
    const resDay30 = evaluateStreakClaim(recordDay29, day30Ts);

    expect(resDay30.canClaim).toBe(true);
    expect(resDay30.claimedDay).toBe(30);
    expect(resDay30.newStreak).toBe(30);
    expect(resDay30.coinsAwarded).toBe(10000);
    expect(resDay30.cycleCompleted).toBe(true);
    expect(resDay30.code).toBe("CYCLE_COMPLETED");

    // Claim Day 31 (Day 1 of new cycle)
    const recordDay30: StoredStreakRecord = {
      playerId: "p1",
      currentStreak: 30,
      longestStreak: 30,
      cycleCount: 0,
      lastClaimedDate: "2026-09-30",
      lastClaimedAt: day30Ts,
      shieldsRemaining: 1, // Shield granted by Day 30
      claimHistory: [],
    };

    const day31Ts = Date.UTC(2026, 9, 1, 12, 0, 0); // October 1st
    const resDay31 = evaluateStreakClaim(recordDay30, day31Ts);

    expect(resDay31.canClaim).toBe(true);
    expect(resDay31.claimedDay).toBe(1);
    expect(resDay31.newStreak).toBe(1);
    expect(resDay31.newCycleCount).toBe(1);
    expect(resDay31.coinsAwarded).toBe(100);
  });
});

describe("StreakEngine — Streak Shield grants", () => {
  const recordAt = (streak: number, shields: number, lastDate: string, lastAt: number): StoredStreakRecord => ({
    playerId: "p1",
    currentStreak: streak,
    longestStreak: streak,
    cycleCount: 0,
    lastClaimedDate: lastDate,
    lastClaimedAt: lastAt,
    shieldsRemaining: shields,
    claimHistory: [],
  });

  it("grants exactly one shield for claiming Day 30, which the schedule and the UI promise", () => {
    const record = recordAt(29, 0, "2026-09-29", Date.UTC(2026, 8, 29, 12));
    const result = evaluateStreakClaim(record, Date.UTC(2026, 8, 30, 12));
    expect(result.claimedDay).toBe(30);
    expect(result.newShieldsRemaining).toBe(1);
  });

  it("adds the Day 30 shield to shields the player already holds", () => {
    const record = recordAt(29, 2, "2026-09-29", Date.UTC(2026, 8, 29, 12));
    expect(evaluateStreakClaim(record, Date.UTC(2026, 8, 30, 12)).newShieldsRemaining).toBe(3);
  });

  it("still grants the Day 30 shield when a held shield was spent to reach Day 30", () => {
    // Missed a day at Day 29: one shield saves the streak, and landing on Day 30 pays one back.
    const record = recordAt(29, 1, "2026-09-27", Date.UTC(2026, 8, 27, 12));
    const result = evaluateStreakClaim(record, Date.UTC(2026, 8, 30, 12));
    expect(result.shieldUsed).toBe(true);
    expect(result.claimedDay).toBe(30);
    expect(result.newShieldsRemaining).toBe(1);
  });

  it("grants no shield on any other day", () => {
    for (const reward of STREAK_REWARDS_SCHEDULE.filter((r) => r.day !== 30)) {
      expect(shieldsGrantedBy(reward), `day ${reward.day}`).toBe(0);
    }
  });

  it("keeps Day 30's special reward as the Monthly Champion badge", () => {
    const day30 = STREAK_REWARDS_SCHEDULE[29];
    expect(day30.specialRewardType).toBe("badge");
    expect(shieldsGrantedBy(day30)).toBe(1);
  });

  it("still honours a special reward of type shield", () => {
    const reward = { day: 5, coins: 1, description: "d", specialRewardType: "shield" as const };
    expect(shieldsGrantedBy(reward)).toBe(1);
  });

  it("adds a shield special reward and bonusShields together", () => {
    const reward = { day: 5, coins: 1, description: "d", specialRewardType: "shield" as const, bonusShields: 1 };
    expect(shieldsGrantedBy(reward)).toBe(2);
  });
});

describe("StreakEngine — Schedule State Builder", () => {
  it("builds correct schedule state when reward is claimable today", () => {
    const ts = Date.UTC(2026, 8, 5, 10, 0, 0);
    const record: StoredStreakRecord = {
      playerId: "p1",
      currentStreak: 4,
      longestStreak: 4,
      cycleCount: 0,
      lastClaimedDate: "2026-09-04",
      lastClaimedAt: Date.UTC(2026, 8, 4, 10, 0, 0),
      shieldsRemaining: 0,
      claimHistory: [],
    };

    const state = buildStreakState(record, ts);

    expect(state.isClaimableToday).toBe(true);
    expect(state.activeDayInCycle).toBe(5);
    expect(state.schedule).toHaveLength(30);

    // Days 1..4 should be CLAIMED
    expect(state.schedule[0].status).toBe("CLAIMED");
    expect(state.schedule[1].status).toBe("CLAIMED");
    expect(state.schedule[2].status).toBe("CLAIMED");
    expect(state.schedule[3].status).toBe("CLAIMED");

    // Day 5 should be CLAIMABLE
    expect(state.schedule[4].status).toBe("CLAIMABLE");

    // Day 6..30 should be LOCKED
    expect(state.schedule[5].status).toBe("LOCKED");
    expect(state.schedule[29].status).toBe("LOCKED");
  });

  it("builds correct schedule state when already claimed today", () => {
    const ts = Date.UTC(2026, 8, 5, 15, 0, 0);
    const record: StoredStreakRecord = {
      playerId: "p1",
      currentStreak: 5,
      longestStreak: 5,
      cycleCount: 0,
      lastClaimedDate: "2026-09-05",
      lastClaimedAt: Date.UTC(2026, 8, 5, 10, 0, 0),
      shieldsRemaining: 0,
      claimHistory: [],
    };

    const state = buildStreakState(record, ts);

    expect(state.isClaimableToday).toBe(false);
    expect(state.activeDayInCycle).toBe(5);

    // Day 5 should be CLAIMED
    expect(state.schedule[4].status).toBe("CLAIMED");
    // Day 6 should be LOCKED
    expect(state.schedule[5].status).toBe("LOCKED");
  });
});

describe("StreakEngine — a reward opens 24 hours after the last claim", () => {
  const HOUR = 3_600_000;
  const DAY = 24 * HOUR;
  // 02:12 UTC: early in the UTC day, which is the claim that showed "Next reward in 21:48:07" under the old rule.
  const claimedAt = Date.UTC(2026, 8, 1, 2, 12, 0);
  const record = (overrides: Partial<StoredStreakRecord> = {}): StoredStreakRecord => ({
    playerId: "p1",
    currentStreak: 2,
    longestStreak: 2,
    cycleCount: 0,
    lastClaimedDate: "2026-09-01",
    lastClaimedAt: claimedAt,
    shieldsRemaining: 0,
    claimHistory: [],
    ...overrides,
  });

  it("opens the next reward exactly 24 hours later, whatever time of day the claim was made", () => {
    for (const hour of [0, 2, 12, 23]) {
      const at = Date.UTC(2026, 8, 1, hour, 12, 0);
      const rec = record({ lastClaimedAt: at });
      expect(evaluateStreakClaim(rec, at + DAY - 1).canClaim, `${hour}:12 + 24h - 1ms`).toBe(false);
      expect(evaluateStreakClaim(rec, at + DAY).canClaim, `${hour}:12 + 24h`).toBe(true);
    }
  });

  it("starts a full 24:00:00 countdown at the moment of the claim, not a countdown to UTC midnight", () => {
    for (const at of [Date.UTC(2026, 8, 1, 2, 12, 0), Date.UTC(2026, 8, 1, 23, 50, 0)]) {
      const state = buildStreakState(record({ lastClaimedAt: at, lastClaimedDate: "2026-09-01" }), at);
      expect(state.isClaimableToday).toBe(false);
      expect(state.nextResetAt - at).toBe(DAY);
    }
  });

  it("counts the time left down from that fixed moment as the clock moves", () => {
    const state = buildStreakState(record(), claimedAt + 5 * HOUR);
    expect(state.nextResetAt).toBe(claimedAt + DAY);
    expect(state.isClaimableToday).toBe(false);
  });

  it("makes the reward claimable the instant the 24 hours are up", () => {
    expect(buildStreakState(record(), claimedAt + DAY - 1).isClaimableToday).toBe(false);
    const open = buildStreakState(record(), claimedAt + DAY);
    expect(open.isClaimableToday).toBe(true);
    expect(open.activeDayInCycle).toBe(3);
  });

  it("keeps the streak for a claim made any time up to 48 hours after the last one", () => {
    for (const elapsed of [DAY, DAY + 7 * HOUR, 2 * DAY - 1]) {
      const result = evaluateStreakClaim(record(), claimedAt + elapsed);
      expect(result.code).toBe("SUCCESS");
      expect(result.newStreak).toBe(3);
      expect(result.shieldUsed).toBe(false);
    }
  });

  it("ends the streak once 48 hours have passed, with no shield to save it", () => {
    const result = evaluateStreakClaim(record(), claimedAt + 2 * DAY);
    expect(result.code).toBe("STREAK_RESET");
    expect(result.newStreak).toBe(1);
  });

  it("spends a shield, if there is one, when 48 hours have passed", () => {
    const result = evaluateStreakClaim(record({ shieldsRemaining: 1 }), claimedAt + 2 * DAY);
    expect(result.shieldUsed).toBe(true);
    expect(result.newStreak).toBe(3);
    expect(result.newShieldsRemaining).toBe(0);
  });

  it("does not let two claims either side of UTC midnight both count, which the calendar rule allowed", () => {
    const lateClaim = Date.UTC(2026, 8, 1, 23, 59, 59, 900);
    const rec = record({ lastClaimedAt: lateClaim });
    const result = evaluateStreakClaim(rec, Date.UTC(2026, 8, 2, 0, 0, 0, 100));
    expect(result.canClaim).toBe(false);
    expect(result.code).toBe("ALREADY_CLAIMED");
  });

  it("names the moment a running streak lapses while a reward is waiting, and never otherwise", () => {
    const waiting = buildStreakState(record(), claimedAt + DAY + HOUR);
    expect(waiting.isClaimableToday).toBe(true);
    expect(waiting.claimDeadlineAt).toBe(claimedAt + 2 * DAY);
    expect(waiting.nextResetAt).toBe(claimedAt + 2 * DAY);

    expect(buildStreakState(record(), claimedAt + HOUR).claimDeadlineAt).toBeNull(); // still locked
    expect(buildStreakState(null, claimedAt).claimDeadlineAt).toBeNull(); // nothing to lose yet
    expect(buildStreakState(record(), claimedAt + 3 * DAY).claimDeadlineAt).toBeNull(); // already lapsed
  });

  it("stamps the server's own time on the state, so a phone with a wrong clock can still count correctly", () => {
    const at = claimedAt + 3 * HOUR;
    expect(buildStreakState(record(), at).serverNow).toBe(at);
  });

  it("treats an older record with no claim time as claimed at the start of its UTC day", () => {
    const legacy = record({ lastClaimedAt: null, lastClaimedDate: "2026-09-01" });
    expect(evaluateStreakClaim(legacy, Date.UTC(2026, 8, 1, 23, 59, 59)).canClaim).toBe(false);
    expect(evaluateStreakClaim(legacy, Date.UTC(2026, 8, 2, 0, 0, 0)).canClaim).toBe(true);
  });

  it("still keeps the streak at the last moment the old midnight rule would have, so no streak breaks on the day this ships", () => {
    // The calendar rule let a claim made any time on Sep 2 continue a streak last claimed on Sep 1.
    const lastMomentOfOldWindow = Date.UTC(2026, 8, 2, 23, 59, 59, 999);
    for (const hour of [0, 1, 6, 12, 18, 23]) {
      const rec = record({ lastClaimedAt: Date.UTC(2026, 8, 1, hour, 30, 0) });
      const result = evaluateStreakClaim(rec, lastMomentOfOldWindow);
      expect(result.canClaim, `claimed at ${hour}:30`).toBe(true);
      expect(result.code, `claimed at ${hour}:30`).toBe("SUCCESS");
      expect(result.shieldUsed, `claimed at ${hour}:30`).toBe(false);
    }
  });
});

/** A streak service wired to a real in-memory wallet through the reward gateway, with separate clocks for the streak day and for payment. */
function gatewayService(streakClock: { now: number }) {
  const repo = new InMemoryEconomyRepository();
  const economyService = new EconomyService(repo);
  const payClock = { now: streakClock.now };
  const gateway = new RewardGateway({
    economy: economyService,
    repository: new InMemoryRewardRepository(),
    risk: new RiskService(),
    trust: new TrustService(),
    now: () => payClock.now,
  });
  const service = new StreakService({
    economyService,
    rewardGateway: gateway,
    postgrestConfig: null,
    now: () => streakClock.now,
  });
  /** Let a day pass for payment and run the sweep, without moving the streak's own day. */
  const release = async () => {
    payClock.now += VESTING_MS + 1_000;
    await gateway.releaseDue();
  };
  return { service, economyService, release };
}

describe("StreakService — In-Memory Integration", () => {
  it("claims Day 1 and idempotently prevents duplicate claims", async () => {
    const clock = { now: Date.UTC(2026, 8, 1, 10, 0, 0) };
    const { service } = gatewayService(clock);

    // 1. Initial State: Claimable Day 1
    const state0 = await service.getStreak("user_123");
    expect(state0.isClaimableToday).toBe(true);
    expect(state0.currentStreak).toBe(0);

    // 2. Execute First Claim
    const claim1 = await service.claimStreak("user_123", "member");
    expect(claim1.success).toBe(true);
    expect(claim1.claimedDay).toBe(1);
    expect(claim1.newStreak).toBe(1);
    expect(claim1.coinsAwarded).toBe(100);

    // 3. Immediately re-fetch: should show claimed today
    const state1 = await service.getStreak("user_123");
    expect(state1.isClaimableToday).toBe(false);
    expect(state1.currentStreak).toBe(1);

    // 4. Duplicate claim on same day: should fail gracefully
    const claimDuplicate = await service.claimStreak("user_123", "member");
    expect(claimDuplicate.success).toBe(false);
    expect(claimDuplicate.code).toBe("ALREADY_CLAIMED");
    expect(claimDuplicate.coinsAwarded).toBe(0);

    // 5. Advance to next UTC day
    clock.now = Date.UTC(2026, 8, 2, 10, 0, 0);
    const stateDay2 = await service.getStreak("user_123");
    expect(stateDay2.isClaimableToday).toBe(true);
    expect(stateDay2.activeDayInCycle).toBe(2);

    // 6. Claim Day 2
    const claim2 = await service.claimStreak("user_123", "member");
    expect(claim2.success).toBe(true);
    expect(claim2.claimedDay).toBe(2);
    expect(claim2.newStreak).toBe(2);
    expect(claim2.coinsAwarded).toBe(120);
  });

  it("shows a full 24 hours until the next reward after a real claim, even one made just before UTC midnight", async () => {
    const clock = { now: Date.UTC(2026, 8, 1, 23, 50, 0) };
    const { service } = gatewayService(clock);

    const claim = await service.claimStreak("late_player", "member");
    expect(claim.success).toBe(true);
    expect(claim.updatedState.nextResetAt - clock.now).toBe(24 * 3_600_000);

    // Ten minutes later it is a new UTC day, which used to reopen the reward. It must not.
    clock.now = Date.UTC(2026, 8, 2, 0, 0, 0);
    const tooSoon = await service.claimStreak("late_player", "member");
    expect(tooSoon.success).toBe(false);
    expect(tooSoon.code).toBe("ALREADY_CLAIMED");
    expect(tooSoon.message).not.toMatch(/00:00 UTC/);
  });

  it("pays once when two claims race either side of UTC midnight", async () => {
    // Each request reads the clock when it starts, before either has saved anything, so both see a player
    // with no claim yet. The payment key must still collapse them, which a key made from the UTC date cannot.
    const clock = { now: Date.UTC(2026, 8, 1, 23, 59, 59, 900) };
    const { service, economyService, release } = gatewayService(clock);

    const first = service.claimStreak("racer", "member");
    clock.now = Date.UTC(2026, 8, 2, 0, 0, 0, 100);
    const second = service.claimStreak("racer", "member");
    await Promise.all([first, second]);
    await release();

    const credits = (await economyService.getLedger("racer", { limit: 20 })).filter(
      (entry) => entry.entryType === "DAILY_REWARD_CREDIT",
    );
    expect(credits).toHaveLength(1);
  });

  it("pays each later claim separately, because each names a different previous claim", async () => {
    const clock = { now: Date.UTC(2026, 8, 1, 10, 0, 0) };
    const { service, economyService, release } = gatewayService(clock);

    await service.claimStreak("steady", "member");
    clock.now += 24 * 3_600_000;
    const second = await service.claimStreak("steady", "member");
    expect(second.success).toBe(true);
    await release();

    const credits = (await economyService.getLedger("steady", { limit: 20 })).filter(
      (entry) => entry.entryType === "DAILY_REWARD_CREDIT",
    );
    expect(credits.map((entry) => entry.amount).sort()).toEqual(["100", "120"]);
  });

  it("refuses a coin-bearing claim when there is nothing to pay through, and does not advance the streak", async () => {
    const service = new StreakService({ economyService: null, postgrestConfig: null, now: () => Date.UTC(2026, 8, 1, 10, 0, 0) });

    const claim = await service.claimStreak("user_123", "member");

    expect(claim).toMatchObject({ success: false, coinsAwarded: 0 });
    expect((await service.getStreak("user_123")).currentStreak).toBe(0);
  });
});

describe("StreakService — real EconomyService wallet crediting (regression)", () => {
  // Previously, a player whose identity had never touched the (dev,
  // in-memory) economy store before — e.g. their very first daily-streak
  // claim, before ever playing a paid match — got a claim response that
  // said success:true and a specific coin count, while the wallet was
  // NEVER actually credited: `adminAdjustWallet` threw IdentityNotFoundError,
  // StreakService caught it silently and fell back to a stale "0" balance.
  // The coins now arrive through the reward gateway; these tests still prove
  // the wallet really is credited, once the reward has vested.
  it("credits a brand-new, never-before-registered guest identity once its first reward vests", async () => {
    const clock = { now: Date.UTC(2026, 8, 1, 10, 0, 0) };
    const { service, economyService, release } = gatewayService(clock);
    const playerId = "guest_never_seen_before";

    // Sanity: this identity has genuinely never touched the economy store.
    await expect(economyService.getWallet(playerId)).rejects.toThrow(/not registered/i);

    const claim1 = await service.claimStreak(playerId, "guest");
    expect(claim1.success).toBe(true);
    expect(claim1.coinsAwarded).toBe(100);
    expect(claim1.pendingUntil).toBeDefined();

    // The claim registered the identity and reports the balance as it really is:
    // the reward is pending, so nothing has been added yet.
    const startingBalance = BigInt(claim1.walletBalance);
    expect(startingBalance).toBeGreaterThan(0n);

    await release();

    // The ledger row must be tagged DAILY_REWARD_CREDIT, not the generic
    // ADMIN_ADJUSTMENT — reusing that type made every streak claim render
    // as "Adjustment" in the wallet drawer and pollute the Operational
    // Audit Logs' "Wallet Adjustment" (manual-top-up) trail.
    const ledger = await economyService.getLedger(playerId, { limit: 10 });
    expect(ledger.find((e) => e.amount === "100")?.entryType).toBe("DAILY_REWARD_CREDIT");

    // An independent wallet read (mirrors the client's post-claim refresh) sees the credit.
    const wallet = await economyService.getWallet(playerId);
    expect(BigInt(wallet.balance)).toBe(startingBalance + 100n);
    expect(wallet.identityKind).toBe("guest");

    // Day 2 adds another 120 on top, proving this is not a one-off of wallet creation.
    clock.now = Date.UTC(2026, 8, 2, 10, 0, 0);
    const claim2 = await service.claimStreak(playerId, "guest");
    expect(claim2.success).toBe(true);
    expect(claim2.coinsAwarded).toBe(120);
    await release();
    expect(BigInt((await economyService.getWallet(playerId)).balance)).toBe(startingBalance + 220n);
  });

  it("registers a member identity's kind correctly (not defaulted to guest)", async () => {
    const { service, economyService } = gatewayService({ now: Date.UTC(2026, 8, 1, 10, 0, 0) });

    const playerId = "member_never_seen_before";
    const claim = await service.claimStreak(playerId, "member");
    expect(claim.success).toBe(true);

    const wallet = await economyService.getWallet(playerId);
    expect(wallet.identityKind).toBe("member");
  });
});
