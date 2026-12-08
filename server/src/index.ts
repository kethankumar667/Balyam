import "dotenv/config";
import express from "express";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@shared/types.js";
import { registerSocketHandlers } from "./sockets/index.js";
import { RoomManager } from "./rooms/RoomManager.js";
import { logger } from "./lib/logger.js";
import { globalRateLimiter, machineRateLimiter } from "./lib/rateLimiter.js";
import { turnStatus } from "./lib/iceServers.js";
import { verificationMode } from "./lib/supabaseAuth.js";
import { redactLastErrors } from "./lib/healthRedaction.js";
import { createReadinessCheck, readinessHandler } from "./lib/readiness.js";
import { readTrustProxyHops } from "./lib/trustProxy.js";
import { serverResourceTracker } from "./reliability/ResourceTracker.js";
import { memoryMonitor } from "./reliability/MemoryMonitor.js";
import { metricsCollector } from "./observability/MetricsCollector.js";
import { securityHeaders } from "./security/SecurityMiddleware.js";
import {
  assertOperationalAuthConfigured,
  operationalAuthStatus,
} from "./security/operationalAuth.js";
import { createOperationalRouter } from "./observability/OperationalController.js";
import { createDashboardRouter } from "./admin/DashboardController.js";
import { createAuditRouter } from "./admin/AuditController.js";
import { createAdminUsersRouter } from "./admin/AdminUsersController.js";
import { adminPlayerService } from "./admin/AdminPlayerService.js";
import { attachPlayerIdentity } from "./auth/identity.js";
import { authRouter } from "./auth/AuthController.js";
import { assertGuestTokenDurabilityConfigured } from "./auth/guestToken.js";
import { assertSeatTokenConfigured } from "./lib/seatToken.js";
import { initialiseProgressionStore, persistenceStatus, progressionRepository } from "./persistence/index.js";
import { initialiseEconomyStore, economyStoreStatus } from "./economy/index.js";
import { createEconomyRouter } from "./economy/EconomyController.js";
import type { EconomyService } from "./economy/EconomyService.js";
import { initialiseReviewsStore, reviewsStoreStatus } from "./reviews/index.js";
import { initialiseRoomSnapshotStore, roomSnapshotStoreStatus, pingRoomSnapshotStore } from "./rooms/durability/index.js";
import { createReviewsRouter, createAdminReviewsRouter } from "./reviews/ReviewsController.js";
import { createAdminFeedbackRouter } from "./admin/AdminFeedbackController.js";
import { hydrateProgression } from "./persistence/hydrate.js";
import { progressionSync } from "./persistence/ProgressionSync.js";
import { profileRouter } from "./profile/ProfileController.js";
import { profileService } from "./profile/ProfileService.js";
import { scorecardRouter } from "./profile/ScorecardController.js";
import { supportRouter, setFeedbackStore } from "./support/SupportController.js";
import { initialiseFeedbackStore, feedbackStoreStatus } from "./support/feedbackStore.js";
import { startFeedbackRetentionJob, feedbackRetentionDaysFromEnv } from "./support/FeedbackRetentionJob.js";
import { rankingRouter } from "./ranking/RankingController.js";
import { seasonRouter } from "./seasons/SeasonController.js";
import { StreakService } from "./streak/StreakService.js";
import { RewardGateway } from "./rewards/RewardGateway.js";
import { TransferPolicy } from "./rewards/TransferPolicy.js";
import { createRewardsRouter } from "./rewards/RewardsController.js";
import { createFaucetRouter } from "./rewards/FaucetController.js";
import { HourlyFaucetService } from "./rewards/HourlyFaucetService.js";
import { carryOverStore, initialiseCarryOverStore } from "./rewards/carryOverBoot.js";
import { startIdleGuestPurge } from "./auth/idleGuestPurge.js";
import { createCarryOverRouter } from "./rewards/GuestCarryOverController.js";
import { GuestCarryOverService } from "./rewards/GuestCarryOverService.js";
import { createRiskAdminRouter } from "./admin/RiskAdminController.js";
import { riskService } from "./rewards/RiskService.js";
import { findFeedingPatterns } from "./rewards/CollusionReport.js";
import { trustService } from "./rewards/TrustService.js";
import { rewardStore, initialiseRewardStore, orderedRiskPersistence } from "./rewards/store.js";
import { ABNORMAL_WINDOW_MS } from "./rewards/SessionRules.js";
import { matchHistoryService } from "./profile/MatchHistoryService.js";
import { createStreakRouter } from "./streak/StreakController.js";
import { memberRegisteredAt } from "./auth/registration.js";
import { Game2048StatsService } from "./games2048/Game2048StatsService.js";
import { createGame2048StatsRouter } from "./games2048/Game2048StatsController.js";
import { CosmeticsService } from "./cosmetics/CosmeticsService.js";
import { createCosmeticsRouter } from "./cosmetics/CosmeticsController.js";
import { readPostgrestConfig, PostgrestClient } from "./persistence/postgrest.js";
import { GangRepository } from "./gang/GangRepository.js";
import { startGangRetentionJob } from "./gang/GangRetentionJob.js";
import { GangService } from "./gang/GangService.js";
import { createGangRouter } from "./gang/GangController.js";
import { registerGangSocketHandlers } from "./gang/GangSocketHandlers.js";
import { createPresenceSources } from "./gang/presenceSources.js";
import { ReferralService } from "./referrals/ReferralService.js";
import { ReferralBonusService } from "./referrals/ReferralBonusService.js";
import { ReferralNotifier } from "./referrals/ReferralNotifier.js";
import { ReferralAdminService } from "./referrals/ReferralAdminService.js";
import { createReferralAdminRouter } from "./referrals/ReferralAdminController.js";
import { createReferralRouter } from "./referrals/ReferralController.js";

/**
 * Refuse to boot a production process that cannot protect its own telemetry.
 *
 * Deliberately the FIRST thing that runs, before a port is bound or a monitor
 * is started. The failure being prevented is a server that starts perfectly,
 * reports itself healthy, and publishes room summaries and event timelines to
 * anyone who asks — a silence nobody notices. A process that exits on boot is
 * noticed within a minute of the deploy.
 *
 * Outside production this only warns. `npm run dev` keeps needing zero
 * infrastructure, and the operational endpoints answer 401 there rather than
 * opening, so local behaviour is honest without being obstructive.
 */
try {
  assertOperationalAuthConfigured();
  assertGuestTokenDurabilityConfigured();
  assertSeatTokenConfigured();
} catch (err) {
  logger.error({
    message: `Startup aborted: ${err instanceof Error ? err.message : String(err)}`,
    module: "SERVER",
  });
  process.exit(1);
}

// Not fatal (the app supports running without accounts), but never silent: with no Supabase variables a
// production process cannot tell a member from a stranger, so every member-only route refuses everyone.
if ((process.env.NODE_ENV ?? "").trim().toLowerCase() === "production" && verificationMode() === "off") {
  logger.error({
    message:
      "Account verification is OFF in production: SUPABASE_JWT_SECRET (or SUPABASE_URL + SUPABASE_ANON_KEY) is not set. " +
      "Member-only features will refuse every request until it is. GET /health reports this under `auth`.",
    module: "SECURITY",
  });
}

memoryMonitor.start(30_000);

const PORT = Number(process.env.PORT) || 4000;
/**
 * Allowed browser origins, comma-separated.
 *
 * A single hard-coded origin is how this broke in production: CLIENT_ORIGIN
 * was set to a hostname that was not the deployed client, and nothing
 * complained. Browsers do NOT enforce CORS on WebSocket handshakes, so the
 * happy path kept working and hid the mismatch completely. Only socket.io's
 * long-polling FALLBACK is CORS-checked, so the misconfiguration surfaced
 * exactly when the network was bad enough to need the fallback: a phone
 * changing networks could never reconnect, while everything looked fine on
 * wifi.
 *
 * Accepting a list makes the preview/production/custom-domain case normal
 * rather than a redeploy, and `originAllowed` below logs every rejection so
 * the next mismatch announces itself instead of hiding.
 */
const CLIENT_ORIGINS = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

function originAllowed(origin: string | undefined, cb: (err: Error | null, ok?: boolean) => void): void {
  // No Origin header at all: curl, health checks, server-to-server. Not a
  // browser, so CORS is not the relevant control.
  if (!origin) return cb(null, true);
  if (CLIENT_ORIGINS.includes(origin.replace(/\/$/, ""))) return cb(null, true);
  logger.warn({
    message: `Blocked origin "${origin}". Allowed: ${CLIENT_ORIGINS.join(", ")}. ` +
      "Websocket traffic bypasses CORS, so this only breaks the polling fallback " +
      "— which is what a reconnecting phone needs.",
    module: "CORS",
  });
  cb(null, false);
}
const startTime = Date.now();

const app = express();
// Behind a reverse proxy (Render) every request arrives from the proxy's address unless Express is told
// how many proxies to trust. Without this the per-IP rate limiters and the per-network guest limit would
// put every visitor in one bucket. Set TRUST_PROXY_HOPS to the number of proxies in front of the server
// (Render: 1). Left unset, nothing is trusted — correct for local development — and in production the
// guest-network limit stays off rather than lock everyone out (see auth/guestNetworkLimiter.ts).
const trustProxy = readTrustProxyHops(process.env.TRUST_PROXY_HOPS);
// A value that is set but unusable (a deploy once had `true`) used to be ignored silently; say so instead.
if (trustProxy.warning) logger.error({ message: trustProxy.warning, module: "SECURITY" });
if (trustProxy.hops !== null) app.set("trust proxy", trustProxy.hops);
app.use(securityHeaders);
app.use(cors({ origin: originAllowed }));
app.use(express.json());

/**
 * Resolve who is calling, before any router reads a player id.
 *
 * Global and non-rejecting: it sets `req.player` when a credential verifies
 * and leaves it unset otherwise. Public routes carry on regardless; the
 * `require*` guards on the private ones do the refusing.
 *
 * Mounted here rather than per-router so there is exactly one place identity
 * is derived. Six routers each doing their own version of this is how they
 * ended up with six different amounts of it — which is to say, none.
 */
app.use(attachPlayerIdentity);

/** Issues guest identities. Must not sit behind a guard that needs one. */
app.use("/api/auth", authRouter);

app.use("/api/profile", profileRouter);
app.use("/api/profile", scorecardRouter);
app.use("/api/support", supportRouter);
app.use("/api/ranking", rankingRouter);
app.use("/api/seasons", seasonRouter);

// Telemetry & Health endpoint
app.get("/health", (_req, res) => {
  const memoryUsage = process.memoryUsage();
  const uptimeSec = Math.floor((Date.now() - startTime) / 1000);
  const activeRooms = roomManager.getRoomCount();
  const socketCount = io.engine.clientsCount;

  // Public on purpose (pingers, runbooks), so counts and timestamps stay but raw error text does not.
  res.json(redactLastErrors({
    status: "healthy",
    uptimeSec,
    activeRooms,
    socketCount,
    // Lets you confirm a TURN provisioning change took effect without
    // reading logs or starting a call. See docs/runbooks/turn-server.md.
    turn: turnStatus(),
    // Same idea for accounts: "off" here and a client that thinks it is
    // signed in is the one misconfiguration whose only other symptom is
    // everybody quietly hosting sealed rooms.
    auth: verificationMode(),
    // Whether the operational API can authorize anyone at all. Never the key
    // itself — just which of the two doors exist, so a deploy that lost its
    // configuration is visible without waiting for a 401 to be noticed.
    operational: operationalAuthStatus(),
    // Where progression lives, and whether writes are landing. `durable:false`
    // in production is the P0-3 finding, live — and a rising `failed` count is
    // a store that has started refusing writes, which is otherwise invisible
    // until the next restart throws the data away.
    progression: { ...persistenceStatus(), sync: progressionSync.status() },
    // Same "durable vs in-memory" story as progression, plus the queued
    // settlement/refund counters — a rising `failed` count here means real
    // matches are finishing without their settlement/refund landing; see
    // EconomySettlementQueue's own doc comment for the reconciliation path.
    economy: {
      ...economyStoreStatus(),
      queue: roomManager.economySettlementQueueStatus(),
    },
    reviews: reviewsStoreStatus(),
    feedback: feedbackStoreStatus(),
    durability: roomSnapshotStoreStatus(),
    memory: {
      heapUsedMb: Math.round((memoryUsage.heapUsed / 1024 / 1024) * 100) / 100,
      heapTotalMb: Math.round((memoryUsage.heapTotal / 1024 / 1024) * 100) / 100,
      rssMb: Math.round((memoryUsage.rss / 1024 / 1024) * 100) / 100,
    },
    timestamp: new Date().toISOString(),
  }));
});

const server = http.createServer(app);

const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
  cors: { origin: originAllowed, methods: ["GET", "POST"], credentials: true },
  /**
   * Notice dead connections sooner than the defaults allow.
   *
   * socket.io defaults to pingInterval 25s + pingTimeout 20s, so a client
   * whose network vanished could go up to ~45 seconds before the server
   * marked it away — and the client stayed equally convinced it was still
   * connected. On a phone switching from wifi to mobile data that is most of
   * the time the player spends staring at a frozen board.
   *
   * 10s + 10s halves the worst case. The cost is a heartbeat every 10s per
   * socket, which is a few bytes.
   */
  pingInterval: 10_000,
  pingTimeout: 10_000,
});

/**
 * Economy V1's boot-time wiring — the one thing Phase 5/6 deliberately left
 * undone ("constructor injection only, no `economyRepository()`-style
 * factory"). Resolved before `RoomManager` is constructed, top-level await,
 * because RoomManager needs a live `EconomyService` INSTANCE at
 * construction time, not merely a later readiness check — unlike
 * progression, whose readiness `boot()` awaits further down but whose
 * repository selection doesn't gate anything else at module-load time.
 *
 * Same failure shape as `assertOperationalAuthConfigured()` above: any
 * throw here (a misconfigured production deployment — see
 * `economy/index.ts`'s own refusal-to-start guard) aborts startup loudly,
 * rather than letting a partially-configured process come up and silently
 * run Economy V1 in memory.
 */
let economyService: EconomyService | undefined;
try {
  const economyBoot = await initialiseEconomyStore();
  economyService = economyBoot.service ?? undefined;
  if (economyService) {
    profileService.setEconomyService(economyService);
    await profileService.hydrateMilestonesFromEconomy();
  }
} catch (err) {
  logger.error({
    message: `Startup aborted: ${err instanceof Error ? err.message : String(err)}`,
    module: "SERVER",
  });
  process.exit(1);
}

/**
 * Reviews & Testimonials V1's boot-time wiring — same shape as the economy
 * block immediately above, one step simpler because nothing else at
 * module-load time needs a `ReviewsService` instance the way `RoomManager`
 * needs `economyService` at construction.
 */
let reviewsService: Awaited<ReturnType<typeof initialiseReviewsStore>>["service"];
try {
  const reviewsBoot = await initialiseReviewsStore();
  reviewsService = reviewsBoot.service;
} catch (err) {
  logger.error({
    message: `Startup aborted: ${err instanceof Error ? err.message : String(err)}`,
    module: "SERVER",
  });
  process.exit(1);
}
app.use("/api/reviews", createReviewsRouter(reviewsService));
app.use("/api/admin/reviews", createAdminReviewsRouter(reviewsService));
app.use("/api/admin/feedback", createAdminFeedbackRouter());

/**
 * Where the feedback / contact inbox lives. Unlike reviews this never stops the server from starting: a missing
 * migration makes saving a message answer 503 (and the form keep the text), not take every game offline.
 */
const feedbackBoot = await initialiseFeedbackStore();
setFeedbackStore(feedbackBoot.store);

/**
 * Cosmetics Economy Sink & Customization API.
 * Server-authoritative catalog, atomic purchases, equipment loadouts, and achievement grants.
 *
 * Mirrors economy's own repository selection (`initialiseEconomyStore`)
 * rather than deciding independently: this used to always construct
 * `InMemoryCosmeticsRepository` regardless of `economyStoreStatus()`, so
 * every purchased cosmetic, equipped slot, and entitlement lived only in
 * process memory — even in a fully Supabase-configured deployment — and was
 * wiped on the next restart or redeploy. Following `economyStoreStatus()`
 * here (rather than re-deriving from env independently) also keeps cosmetics
 * and economy in lockstep with `ALLOW_EPHEMERAL_ECONOMY`-style overrides:
 * if economy fell back to memory for any reason, cosmetics does too, instead
 * of pointing at a Supabase store the wallet debits never actually reach.
 *
 * Constructed BEFORE `RoomManager` (moved up from its original position
 * below) so it can be injected there — `RoomManager.setCosmetics` needs it
 * to verify a player actually owns a cosmetic before broadcasting it into
 * room state, closing a gap where any connected client could otherwise
 * claim any catalog cosmetic over the socket with no ownership check.
 */
const cosmeticsService = new CosmeticsService(
  economyStoreStatus().kind === "supabase"
    ? { postgrestConfig: readPostgrestConfig() }
    : { economyRepository: economyService?.getRepository() },
);
await cosmeticsService.assertCatalogIntegrity();
await cosmeticsService.assertRarityPricing();

const snapshotStore = await initialiseRoomSnapshotStore();
let shuttingDown = false;
const checkReadiness = createReadinessCheck({
  snapshots: pingRoomSnapshotStore,
  progression: () => progressionRepository().ping(),
  economy: async () => { if (economyService) await economyService.getRepository().ping(); },
  rewards: () => rewardStore.ping(),
  reviews: () => reviewsService.ping(),
});
app.get("/ready", readinessHandler(checkReadiness, () => shuttingDown));
const roomManager = new RoomManager(io, economyService, cosmeticsService, snapshotStore);
// A finished match that beat a player's own record is told to that player's socket, so every game can show the popup.
profileService.setNewRecordListener((playerId, result, roomCode) => roomManager.announceNewRecord(roomCode, playerId, result));
await roomManager.hydrateSnapshots();

try {
  const purgedCount = await snapshotStore.purgeExpiredSnapshots();
  if (purgedCount > 0) {
    logger.info({
      message: `Cleaned up ${purgedCount} expired room snapshots on startup`,
      module: "DURABILITY",
    });
  }
} catch (err) {
  logger.warn({
    message: `Snapshot store startup purge encountered error: ${err instanceof Error ? err.message : String(err)}`,
    module: "DURABILITY",
  });
}

const snapshotPurgeInterval = setInterval(() => {
  void snapshotStore.purgeExpiredSnapshots().catch((err) => {
    logger.warn({
      message: `Periodic snapshot purge error: ${err instanceof Error ? err.message : String(err)}`,
      module: "DURABILITY",
    });
  });
}, 60 * 60 * 1000);
snapshotPurgeInterval.unref();
// Blocker 06: startup recovery. Discovers and processes any PENDING,
// due-RETRYABLE, or expired-claim PROCESSING terminal intent left behind by
// a prior process (crash, deploy, OOM kill) BEFORE starting periodic
// sweeps — see DurableSettlementWorker's own header for why this is safe
// (every replay is idempotent) and necessary (nothing else recovers this
// automatically).
if (economyService) {
  void roomManager.drainEconomySettlementQueue().catch((err) => {
    logger.error({
      message: `Startup economy recovery sweep failed: ${err instanceof Error ? err.message : String(err)}`,
      module: "SERVER",
    });
  });
}
roomManager.startEconomyRecovery();

/**
 * Economy V1's HTTP surface (wallet, ledger, checkout,
 * settlements — see EconomyController.ts). Built and fully tested in
 * Phase 6 via its own `startTestServer` harness, but never actually
 * mounted onto the real app — every `/api/economy/*` request in
 * production was falling through to Express's default 404 with no route
 * registered at all. Guarded on `economyService` being defined for the
 * same reason `RoomManager`'s constructor takes it as optional: a
 * deployment with no economy store configured (dev, no service-role key)
 * still boots, just without this surface, exactly like `/health`'s
 * `economy` block already tolerates.
 */
if (economyService) {
  app.use("/api/economy", createEconomyRouter(economyService));
}

app.use("/api/cosmetics", createCosmeticsRouter(cosmeticsService));
/**
 * 30-Day Daily Login Streak & Rewards API.
 * Server-authoritative daily progression, protection shields, and milestone rewards.
 */
/**
 * The reward gateway: the one door coins for playing come through. Level
 * milestones and daily streaks both pay through it, so a reward is a ledger row
 * with a reason and a risk state first, vests for a day, and only then reaches
 * the wallet. It is built here, before either, and handed to both; the store it
 * writes to is chosen later in `boot()` (`rewardStore` resolves at call time).
 * With no economy configured it refuses coin rewards honestly rather than
 * pretending to pay them.
 */
const rewardGateway = new RewardGateway({
  economy: economyService ?? null,
  repository: rewardStore,
  risk: riskService,
  trust: trustService,
  // RISK_EVENT_RETENTION_DAYS=0 keeps audit events forever; unset keeps a year.
  ...(process.env.RISK_EVENT_RETENTION_DAYS !== undefined && Number.isFinite(Number(process.env.RISK_EVENT_RETENTION_DAYS))
    ? { riskEventRetentionMs: Math.max(0, Number(process.env.RISK_EVENT_RETENTION_DAYS)) * 86_400_000 }
    : {}),
});
profileService.setRewardGateway(rewardGateway);

/**
 * Friend invitations. The pages and the typed-code check need only the database; the bonus is paid
 * through the reward gateway above, so it can only be built once that exists. Both stay off together
 * when the database or a durable signing key is missing.
 */
const referralConfig = readPostgrestConfig();
const referralKey = process.env.SESSION_SECRET?.trim() ?? "";
const referralDb = referralConfig && referralKey.length >= 32 ? new PostgrestClient(referralConfig) : null;
// Live notices ("Meera joined", "your coins landed") go to each member's personal socket room.
const referralNotifier = referralDb ? new ReferralNotifier(io, referralDb) : null;
const referralBonusService = referralDb ? new ReferralBonusService(referralDb, rewardGateway, referralNotifier ?? undefined) : null;
app.use("/api/referrals", createReferralRouter(referralDb ? new ReferralService(referralDb, referralKey, referralNotifier ?? undefined) : null));
// The coins reach the wallet when the 24-hour hold ends, which only the gateway knows.
rewardGateway.setReleaseListener((record) => {
  if (record.rewardType === "REFERRAL") void referralNotifier?.bonusLanded(record);
});

const streakService = new StreakService({ economyService, cosmeticsService, rewardGateway, registeredAt: memberRegisteredAt });
app.use("/api/streak", createStreakRouter(streakService));

/**
 * 2048 Cloud-Synced Best Scores API.
 * 2048 itself is a client-only solo game (no room, no socket) — this is the
 * one small server surface it needs, so personal bests follow the account.
 */
const game2048StatsService = new Game2048StatsService();
app.use("/api/games/2048/stats", createGame2048StatsRouter(game2048StatsService));

/**
 * BHALYAM Gang (గ్యాంగ్) Communities & Social Lounge API.
 * Server-authoritative persistent clans, roles, squad parties, and Gnapakalu memories.
 */
const gangPostgrestConfig = economyStoreStatus().kind === "supabase" ? readPostgrestConfig() : null;
const gangRepository = new GangRepository(
  gangPostgrestConfig ? new PostgrestClient(gangPostgrestConfig) : null
);
// Messages hold an email address and free text, so a durable inbox also forgets: once a day, anything past the
// retention window (a year unless FEEDBACK_RETENTION_DAYS says otherwise) is removed.
const stopFeedbackRetention: (() => void) | null =
  feedbackBoot.store.kind === "supabase"
    ? startFeedbackRetentionJob(feedbackBoot.store, {
        retentionDays: feedbackRetentionDaysFromEnv(process.env.FEEDBACK_RETENTION_DAYS),
      })
    : null;

let stopGangRetention: (() => void) | null = null;
if (gangRepository.isDurable()) {
  logger.info({ message: "Gang is running on durable Postgres storage.", module: "GANG" });
  stopGangRetention = startGangRetentionJob(gangRepository);
} else {
  logger.warn({
    message:
      "Gang is running on in-memory storage — every community, member, message and coin request " +
      "is lost on restart/redeploy. Configure Supabase to enable durable storage.",
    module: "GANG",
  });
}
const gangService = new GangService(gangRepository, roomManager, io, economyService);
app.use("/api/gang", createGangRouter(gangService));

/**
 * Who is around, for the dots in a Gang's People list. Presence is never stored: a
 * member is online while any signed-in connection of theirs sits in their personal
 * `user:<id>` room, and in a game while they hold a live seat in a running one.
 * Changes are pushed as they are noticed; this sweep notices the ones that happen
 * without a Gang event (a game starting, the last tab closing).
 */
const GANG_PRESENCE_SWEEP_MS = 5_000;
gangService.setPresenceSources(createPresenceSources(io, roomManager));
const gangPresenceTimer = setInterval(() => {
  const seated = roomManager.getActiveGamesByPlayer().keys();
  void gangService.refreshPresence([...gangService.presenceWatchList(), ...seated]);
}, GANG_PRESENCE_SWEEP_MS);
gangPresenceTimer.unref();

/**
 * Trust tiers and the daily transfer cap. The tiers are computed from data the
 * server already holds (account age, matches against signed-in opponents,
 * Gang membership) — nothing about the device or network.
 */
trustService.setProviders({
  accountAgeDays: (id) => {
    const joinedAt = profileService.getProfile(id)?.joinedAt;
    return joinedAt ? Math.max(0, (Date.now() - joinedAt) / 86_400_000) : 0;
  },
  opponentStats: (id) => matchHistoryService.getOpponentStats(id),
  // A Gang of one is not a group of friends, so it does not count toward trust.
  activeGangs: async (id) => (await gangService.getPlayerGangs(id)).filter((m) => m.memberCount >= 2).length,
});
const transferPolicy = economyService
  ? new TransferPolicy({ ledger: economyService, risk: riskService, trust: trustService })
  : null;
gangService.setTransferPolicy(transferPolicy);
app.use(
  "/api/rewards",
  createRewardsRouter({ gateway: rewardGateway, trust: trustService, risk: riskService, transferPolicy }),
);

/** Free coins for signed-in players every four hours; a claim is an ordinary reward-ledger row. */
app.use("/api/faucet", createFaucetRouter(new HourlyFaucetService({ gateway: rewardGateway, registeredAt: memberRegisteredAt })));

/** A guest who signs up brings their coins; both payments go through the gateway, so both are held. */
app.use(
  "/api/carryover",
  createCarryOverRouter(new GuestCarryOverService({ store: carryOverStore, gateway: rewardGateway })),
);


/**
 * Operational surface. The gate lives ON this router (see
 * observability/OperationalController.ts), not beside it, so no handler here
 * can be reached — and no telemetry gathered — before authorization passes.
 */
app.use("/api/operational", createOperationalRouter({ roomManager, io, startTime }));

/**
 * Fast public room liveness endpoint.
 * Allows client rejoin/recovery affordances to verify if a room is active
 * before rendering banners or attempting reconnection.
 */
app.get("/api/rooms/:code/alive", (req, res) => {
  const code = (req.params.code || "").trim().toUpperCase();
  const playerId = typeof req.query.playerId === "string" ? req.query.playerId : undefined;
  const result = roomManager.isRoomAlive(code, playerId);
  res.json(result);
});

/**
 * Admin dashboard's Supabase-backed metrics. Same gate, separate router: this
 * one reads `ProgressionRepository`, never `RoomManager` — see
 * admin/DashboardController.ts for why that boundary matters.
 */
app.use("/api/admin/dashboard", createDashboardRouter());
app.use("/api/admin/users", createAdminUsersRouter());
app.use(
  "/api/admin/risk",
  createRiskAdminRouter({
    gateway: rewardGateway,
    repository: rewardStore,
    risk: riskService,
    trust: trustService,
    collusion: () => findFeedingPatterns(matchHistoryService.allMatchesByPlayer(), Date.now()),
  }),
);
// The referral console: funnel, coins waiting, the campaign editor, and withdrawing one pending bonus.
app.use(
  "/api/admin/referrals",
  createReferralAdminRouter(referralDb ? new ReferralAdminService(referralDb, rewardGateway, rewardStore) : null),
);

/**
 * Audit Logs console — settlement events + admin wallet adjustments merged
 * into one feed (see admin/AuditController.ts). Guarded the same way
 * `/api/economy` is: a deployment with no economy store configured still
 * boots, just without this surface, since both sources live in the economy
 * repository.
 */
if (economyService) {
  app.use("/api/admin/audit", createAuditRouter(economyService));
}

/**
 * Last stop for anything a handler threw.
 *
 * Express's default handler prints the stack trace into the RESPONSE when
 * NODE_ENV is not production, and file paths and library versions are exactly
 * what someone probing the API wants. One shape for every failure, and the
 * detail goes to the log where the operator can read it.
 *
 * Registered after every route, which is the only place a four-argument error
 * handler is reached.
 */
app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error({
    message: `Unhandled error on ${req.method} ${req.path}: ${err instanceof Error ? err.stack ?? err.message : String(err)}`,
    module: "SERVER",
  });
  if (res.headersSent) return;
  res.status(500).json({ error: "Internal Server Error" });
});

/**
 * Identifies THIS process. Survives nothing: a redeploy, a crash, or a
 * free-tier idle spin-down all produce a new one. A client that sees the id
 * change across a reconnect knows its room was never coming back.
 */
const BOOT_ID = Math.random().toString(36).slice(2, 10);

io.on("connection", (socket) => {
  serverResourceTracker.register("socket", socket.id, "socket_connected");
  metricsCollector.onSocketConnect();
  socket.emit("server:hello", {
    bootId: BOOT_ID,
    uptimeSec: Math.floor((Date.now() - startTime) / 1000),
  });
  logger.info({ message: "Socket client connected", socketId: socket.id, module: "SOCKET" });
  registerSocketHandlers(io, socket, roomManager);
  registerGangSocketHandlers(io, socket, gangService);

  socket.on("disconnect", () => {
    logger.info({ message: "Socket client disconnected", socketId: socket.id, module: "SOCKET" });
    serverResourceTracker.unregister("socket", socket.id);
    metricsCollector.onSocketDisconnect();
    globalRateLimiter.removeSocket(socket.id);
    machineRateLimiter.removeSocket(socket.id);
    // Every OTHER handler that calls into RoomManager from this file
    // (`room:leave`, `game:move`, `room:retryTerminalPersistence`) wraps its
    // call in a catch. This is the one call into RoomManager on this whole
    // socket that never got that treatment, despite firing on every single
    // disconnect — the single highest-frequency entry point into the exact
    // machinery (turn timers, host reassignment, takeover arming) most
    // likely to touch a specific game engine's edge case. A throw here for
    // one room must disconnect only that room's players, never crash the
    // process out from under every other one — see the global
    // `uncaughtException` handler's own comment for why that backstop alone
    // is not enough to lean on.
    try {
      roomManager.handleDisconnect(socket.id);
    } catch (err) {
      logger.error({
        message: `handleDisconnect failed for socket ${socket.id}: ${err instanceof Error ? err.stack ?? err.message : String(err)}`,
        module: "SOCKET",
        socketId: socket.id,
      });
    }
  });
});

/**
 * Boot, in the order the dependencies actually run in.
 *
 * Persistence is chosen and proved reachable BEFORE the port is bound, and
 * memory is refilled from it BEFORE the first request can arrive. Doing either
 * of those lazily produces the same class of bug: a server that looks healthy
 * and answers the first player with an empty profile, or with a reward they
 * already claimed.
 *
 * Any failure here exits rather than degrading. A process that starts without
 * durable progression in production is the exact failure this remediation
 * exists to remove, and it must not be reachable by forgetting one variable.
 */
async function boot(): Promise<void> {
  const persistence = await initialiseProgressionStore();
  await adminPlayerService().hydrate();
  if (persistence.durable) {
    await hydrateProgression();
  } else {
    logger.warn({
      message: "Nothing to restore: progression is in memory, so this process starts empty.",
      module: "PERSISTENCE",
    });
  }

  /*
   * Rewards and risk, restored the same way progression is: pick the store and
   * prove it is reachable (a missing migration stops the boot here, not a player's
   * claim), rebuild risk states and today's abnormal-session counts, rebuild which
   * milestones are already claimed, and pay anything that came due while the
   * process was down. Risk writes are queued behind progression's, because a risk
   * row references the profile row those writes create.
   */
  const rewards = await initialiseRewardStore();
  await initialiseCarryOverStore(economyService);
  // Guests who showed up and did nothing are purged after a quiet period; everyone else is kept whole.
  startIdleGuestPurge();
  riskService.attachStore(orderedRiskPersistence(rewards, (work) => progressionSync.afterPending(work)));
  riskService.hydrate(
    await rewards.listRiskStates(),
    await rewards.listRiskEventsSince(Date.now() - ABNORMAL_WINDOW_MS, "ABNORMAL_SESSION"),
  );
  const claimedMilestones = await profileService.hydrateMilestonesFromRewards(rewards);
  logger.info({
    message: `Reward gateway ready (${rewards.kind}); ${claimedMilestones} milestone claim(s) restored.`,
    module: "REWARDS",
  });
  rewardGateway.startSweeper();
  void rewardGateway.sweep();
  // Friend-invitation bonuses are granted through the gateway, so they start after its store is ready.
  referralBonusService?.startSweeper();
  void referralBonusService?.sweep();

  server.listen(PORT, "0.0.0.0", () => {
    logger.info({
      message: `Server listening on http://0.0.0.0:${PORT} (allowed origins: ${CLIENT_ORIGINS.join(", ")})`,
      module: "SERVER",
    });

    // Which of the three account modes is live. Worth saying at every boot for
    // the same reason as TURN below: "off" is a perfectly normal state for a
    // dev machine and a serious one in production, and nothing else in the
    // running app distinguishes them.
    const auth = verificationMode();
    if (auth === "off") {
      logger.warn({
        message:
          "Sign-ins are NOT verified. `hostKind` is taken at face value, so any " +
          "client can claim to be a member and open a shareable room. Set " +
          "SUPABASE_JWT_SECRET (preferred) or SUPABASE_URL + SUPABASE_ANON_KEY. " +
          "See docs/runbooks/supabase.md.",
        module: "AUTH",
      });
    } else {
      logger.info({
        message: `Sign-ins verified via ${auth === "jwt-secret" ? "the project JWT secret" : "the Supabase auth API"}`,
        module: "AUTH",
      });
    }

    // Guest token durability (SESSION_SECRET) is checked and logged earlier,
    // by `assertGuestTokenDurabilityConfigured()` in the startup gate above —
    // before this process ever binds a port, and hard in production.

    // Say this at every boot. A missing relay is invisible in normal use —
    // voice works on wifi and fails only for players behind a symmetric NAT,
    // which is precisely the group least able to report a useful bug.
    const turn = turnStatus();
    if (turn.configured) {
      logger.info({
        message: `TURN relay active (${turn.mode} credentials, ${turn.urls} url${turn.urls === 1 ? "" : "s"})`,
        module: "TURN",
      });
    } else {
      logger.warn({
        message:
          "No TURN relay configured. Voice will fail for any pair of players " +
          "behind symmetric NATs (mobile data, corporate wifi) and there is no " +
          "client-side workaround. See docs/runbooks/turn-server.md.",
        module: "TURN",
      });
    }
  });
}

void boot().catch((err) => {
  logger.error({
    message: `Startup aborted: ${err instanceof Error ? err.message : String(err)}`,
    module: "SERVER",
  });
  process.exit(1);
});


/**
 * Optional self-ping, to stop a sleep-on-idle host spinning the process down.
 *
 * Set `KEEPALIVE_URL` to this service's own public /health URL. Off unless
 * set, because it is a workaround for a hosting limitation rather than
 * something the app needs.
 *
 * Why it works: hosts that sleep do so on absence of INBOUND traffic. A
 * request the service makes to its own public URL leaves and re-enters
 * through the edge, so it counts. The alternative is an external uptime
 * pinger, which is equally valid and one less thing in this process.
 *
 * Trade-offs, honestly: this keeps the instance awake around the clock, which
 * consumes most of a free tier's monthly instance-hour budget, and it does
 * NOT protect in-progress games from a redeploy or a crash. Only persistence
 * does that.
 */
function startKeepAlive(): void {
  const url = process.env.KEEPALIVE_URL;
  if (!url) return;
  const everyMs = Math.max(60_000, Number(process.env.KEEPALIVE_INTERVAL_MS) || 600_000);
  logger.info({
    message: `Keep-alive pinging ${url} every ${Math.round(everyMs / 1000)}s`,
    module: "KEEPALIVE",
  });
  const timer = setInterval(() => {
    fetch(url, { method: "GET" }).catch((err) => {
      // A failed ping is not worth escalating: the next one is minutes away
      // and the service is fine either way.
      logger.warn({ message: `Keep-alive ping failed: ${String(err)}`, module: "KEEPALIVE" });
    });
  }, everyMs);
  // Never hold the process open on this alone.
  timer.unref?.();
}

startKeepAlive();

/**
 * Stop taking traffic, then finish writing what was already accepted.
 *
 * The drain is the part that matters and the part that is easy to omit. A
 * deploy sends SIGTERM, and progression writes are queued behind their
 * callers — so exiting immediately drops exactly the writes that the redeploy
 * was about to make matter. Draining first is the difference between "survives
 * a deploy" and "survives a deploy unless you were unlucky".
 *
 * The 5s backstop is longer than the old 3s because it now has real work to
 * finish; it is still short enough for any orchestrator's grace period.
 */
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.warn({ message: `Received ${signal}, starting graceful shutdown...`, module: "SERVER" });
  globalRateLimiter.destroy();
  stopGangRetention?.();
  stopFeedbackRetention?.();
  io.close();

  // Stop accepting, and hang up connections that are merely idle. Without
  // this, a keep-alive socket from a load balancer or a health prober holds
  // `server.close()` open for its full timeout.
  server.close();
  server.closeIdleConnections?.();

  /*
   * Drain FIRST, and independently of `server.close()`.
   *
   * The previous version nested the drain inside `server.close()`'s callback,
   * which only fires once every connection has ended. Measured against a real
   * restart, that callback did not fire, the drain never ran, and the process
   * left on the 5-second backstop — silently discarding queued progression
   * writes on every deploy, which is precisely the data loss P0-3 exists to
   * stop. Found by `scripts/persistence/verifyDurability.mjs`, which asserts
   * the flush line appears in the log.
   */
  // Blocker 06: stop periodic recovery before draining, so a sweep firing
  // mid-shutdown does not race the drain loop below.
  roomManager.stopEconomyRecovery();
  // Same reason: a reward sweep firing mid-shutdown must not race the drain.
  rewardGateway.stopSweeper();
  referralBonusService?.stopSweeper();
  void Promise.all([
    referralBonusService?.drain().catch(() => undefined),
    progressionSync.drain().catch(() => undefined),
    // A sweep already paying rewards is allowed to finish; nothing new starts.
    rewardGateway.drain().catch(() => undefined),
    // Speed, not the durability guarantee, now — see
    // DurableSettlementWorker's own header. A terminal intent is already
    // durably persisted (via `attemptSettlementPersistence`/
    // `attemptAbandonmentPersistence`'s own `enqueueX` calls) long before
    // shutdown; draining here just finishes processing anything still pending so a
    // fresh process on the next deploy has less backlog to recover, not
    // because skipping it would lose anything.
    roomManager.drainEconomySettlementQueue().catch(() => undefined),
    // One last write of every live room, so a deploy loses nothing changed
    // since its last broadcast (and no half-written temp file is left behind).
    roomManager.flushSnapshots().catch(() => undefined),
  ]).then(() => {
      const sync = progressionSync.status();
      const economyWorker = roomManager.economySettlementQueueStatus();
      logger.info({
        message:
          `Progression writes flushed (${sync.written} written, ${sync.failed} failed). ` +
          `Economy durable-intent worker drained (${economyWorker?.completed ?? 0} completed, ` +
          `${economyWorker?.replayed ?? 0} replayed, ${economyWorker?.failed ?? 0} failed). ` +
          "HTTP and Socket servers closed.",
        module: "SERVER",
      });
      process.exit(0);
    });

  // Backstop for a drain that cannot finish — a database that has stopped
  // answering must not hold a deploy open indefinitely.
  setTimeout(() => {
    logger.error({
      message: "Shutdown backstop reached; exiting with queued writes possibly unflushed.",
      module: "SERVER",
    });
    process.exit(1);
  }, 8000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGHUP", () => shutdown("SIGHUP"));

/**
 * Last-resort safety net — this process holds EVERY active room in memory,
 * so an exception from any one of them must never take down the others.
 *
 * ── The gap this closes ────────────────────────────────────────────────
 * Before this, neither event had a handler at all. Node's default for an
 * unhandled promise rejection (v15+, no flag override — see `package.json`'s
 * plain `node dist/...` start command) is to crash exactly like an uncaught
 * synchronous throw. A single bug anywhere in a specific room's turn timer,
 * disconnect handler, or match-start flow — reachable by one unlucky board
 * state, not necessarily a common one — was an outage for every concurrent
 * room and every connected player, not just the one that hit it. The
 * connectivity audit this responds to found several call sites exactly this
 * fragile (`handleDisconnect`'s own invocation, `acknowledgeStart`,
 * `requestGameStart`) and hardened those directly
 * with their own try/catch — see each site's own comment — but a boundary
 * this cheap and this final is worth having regardless of how thoroughly the
 * known call sites are covered today: it is the difference between an
 * unforeseen bug in room A logging a stack trace and one taking every other
 * room's players down with it.
 *
 * ── Why these two are NOT symmetric ───────────────────────────────────────
 * `unhandledRejection`: logged only, process stays up. A rejected promise
 * unwound its OWN async chain cleanly — nothing about the shared process
 * state is known to be corrupt, so the room that triggered it degrades (that
 * one operation failed) while every other room keeps running.
 *
 * `uncaughtException`: Node's own guidance is that the stack unwound
 * ABNORMALLY and the process's internal state has no guaranteed integrity
 * from this point on — "just log and keep going" is explicitly the wrong
 * advice for this one. So this still exits, via the SAME graceful
 * `shutdown()` every deploy already uses (drains queued progression/economy
 * writes, closes sockets cleanly) rather than a bare `process.exit()` — the
 * one thing this changes from today's actual crash is that it happens with a
 * full stack trace on record and a clean drain instead of whatever the
 * runtime's own default unhandled-exception path does.
 */
process.on("unhandledRejection", (reason) => {
  logger.error({
    message: `Unhandled promise rejection: ${reason instanceof Error ? reason.stack ?? reason.message : String(reason)}`,
    module: "SERVER",
  });
});

process.on("uncaughtException", (err) => {
  logger.error({
    message: `Uncaught exception — shutting down: ${err instanceof Error ? err.stack ?? err.message : String(err)}`,
    module: "SERVER",
  });
  shutdown("uncaughtException");
});
