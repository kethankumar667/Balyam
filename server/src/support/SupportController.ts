import { Router } from "express";
import { randomUUID } from "node:crypto";
import { logger } from "../lib/logger.js";
import { rateLimitByCaller, callerIp } from "../lib/httpRateLimiter.js";
import { InMemoryFeedbackRepository } from "../persistence/InMemoryFeedbackRepository.js";
import type { FeedbackCategory, FeedbackRepository } from "../persistence/FeedbackRepository.js";

export type { FeedbackRecord } from "../persistence/FeedbackRepository.js";

/**
 * Community reports & support tickets.
 *
 * ── What this replaces ─────────────────────────────────────────────────
 * `CommunityRulesPage.tsx` and `SupportFaqsPage.tsx` used to generate a
 * ticket id (`BHAL-REP-######`) entirely client-side and show it to the
 * player as confirmation — nothing was ever sent anywhere. A player
 * reporting real harassment, or asking for real help, was told "our team
 * will investigate" when no team could, because there was nothing for them
 * to look at. These routes make that true: a submission is persisted
 * server-side and the ticket id returned is the id of a real record.
 *
 * There is still no human moderation queue or admin UI reading this store —
 * that is a separate, larger feature. What changed is narrower and load-
 * bearing: the promise on the confirmation screen is no longer false.
 *
 * In-memory only, matching how the rest of this dev-stage server holds
 * non-critical state — swap for a real table alongside the other
 * `ProgressionRepository`-style persistence work if this needs to survive
 * a restart or be reviewable by a moderator later.
 *
 * `/feedback` (added alongside `/reports`/`/tickets`, Reviews & Testimonials
 * V1) is the general "Leave us Feedback" form, and the Contact Us page files
 * into it too. It started with the same in-memory gap, and lost every unread
 * message whenever the server restarted (on Render's free plan, whenever it
 * spun down). It now has durable storage: a `FeedbackRepository` chosen once at
 * boot (`feedbackStore.ts`, the same repository + boot-chooser shape reviews
 * use), kept for a year and erased with the player who sent it (see
 * `supabase/migrations/20261201000000_feedback_inbox.sql`). `/reports` and
 * `/tickets` are unchanged: nothing in the client calls either, and no admin
 * view reads them.
 */

export interface CommunityReportRecord {
  id: string;
  ticket: string;
  category: string;
  targetName: string | null;
  roomCode: string | null;
  details: string;
  reporterId: string | null;
  createdAt: number;
}

export interface SupportTicketRecord {
  id: string;
  ticket: string;
  category: string;
  email: string;
  roomCode: string | null;
  message: string;
  submitterId: string | null;
  createdAt: number;
}

const communityReports: CommunityReportRecord[] = [];
const supportTickets: SupportTicketRecord[] = [];

/**
 * The general "Leave us Feedback" form — bug reports, suggestions, or
 * anything else that isn't a game/platform review and isn't a community
 * report. Open to anyone, including fully anonymous callers (no
 * `requireIdentity`, matching `/reports` and `/tickets`'s own stance) — it's
 * an inbox an operator reads, never public-facing content, so it does not
 * need the moderation-queue machinery `reviews` has.
 *
 * Where it lives is decided once at boot (`initialiseFeedbackStore`, called
 * from `index.ts`); until then, and in tests, it is an in-memory store.
 */
let feedbackStore: FeedbackRepository = new InMemoryFeedbackRepository();

export function setFeedbackStore(store: FeedbackRepository): void {
  feedbackStore = store;
}

export function getFeedbackStore(): FeedbackRepository {
  return feedbackStore;
}

/** Defense-in-depth cap on the in-memory stores below — these are already
 * documented as throwaway, non-durable state; this just stops an anonymous
 * caller from growing them without bound. Oldest entries are evicted first. */
const MAX_IN_MEMORY_RECORDS = 5000;
function pushBounded<T>(arr: T[], record: T): void {
  arr.push(record);
  if (arr.length > MAX_IN_MEMORY_RECORDS) arr.shift();
}

/** Exposed for tests — not a public read API (these can carry PII). */
export function _allCommunityReports(): readonly CommunityReportRecord[] {
  return communityReports;
}
export function _allSupportTickets(): readonly SupportTicketRecord[] {
  return supportTickets;
}

function genTicket(prefix: "REP" | "TKT"): string {
  const n = Math.floor(100000 + Math.random() * 900000);
  return `BHAL-${prefix}-${n}`;
}

function trimmedOrNull(v: unknown, max = 200): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length > 0 ? t.slice(0, max) : null;
}

export const supportRouter = Router();

/** Open to anonymous callers, so keyed by IP rather than identity — mirrors feedbackRateLimit below. */
const reportsRateLimit = rateLimitByCaller({ capacity: 10, refillPerSec: 10 / 3600, keyOf: callerIp });
const ticketsRateLimit = rateLimitByCaller({ capacity: 10, refillPerSec: 10 / 3600, keyOf: callerIp });

/** POST /api/support/reports — Community Rules "Report an Issue" form. */
supportRouter.post("/reports", reportsRateLimit, (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const details = trimmedOrNull(body.details, 2000);
  if (!details) {
    res.status(400).json({ error: "Details are required" });
    return;
  }

  const record: CommunityReportRecord = {
    id: randomUUID(),
    ticket: genTicket("REP"),
    category: trimmedOrNull(body.category, 60) ?? "Other",
    targetName: trimmedOrNull(body.targetName, 60),
    roomCode: trimmedOrNull(body.roomCode, 12)?.toUpperCase() ?? null,
    details,
    reporterId: req.player?.playerId ?? null,
    createdAt: Date.now(),
  };
  pushBounded(communityReports, record);
  logger.info({ message: "Community report submitted", module: "support", playerId: record.reporterId ?? undefined, ticket: record.ticket, category: record.category });

  res.status(201).json({ ticket: record.ticket });
});

/** POST /api/support/tickets — Support & FAQs "Contact Support" form. */
supportRouter.post("/tickets", ticketsRateLimit, (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = trimmedOrNull(body.email, 200);
  const message = trimmedOrNull(body.message, 2000);
  if (!email || !message) {
    res.status(400).json({ error: "Email and message are required" });
    return;
  }

  const record: SupportTicketRecord = {
    id: randomUUID(),
    ticket: genTicket("TKT"),
    category: trimmedOrNull(body.category, 60) ?? "Other",
    email,
    roomCode: trimmedOrNull(body.roomCode, 12)?.toUpperCase() ?? null,
    message,
    submitterId: req.player?.playerId ?? null,
    createdAt: Date.now(),
  };
  pushBounded(supportTickets, record);
  logger.info({ message: "Support ticket submitted", module: "support", playerId: record.submitterId ?? undefined, ticket: record.ticket, category: record.category });

  res.status(201).json({ ticket: record.ticket });
});

const FEEDBACK_CATEGORIES = new Set(["bug", "suggestion", "other"]);

/** Open to anonymous callers, so keyed by IP rather than identity. */
const feedbackRateLimit = rateLimitByCaller({ capacity: 10, refillPerSec: 10 / 3600, keyOf: callerIp });

/**
 * POST /api/support/feedback — "Leave us Feedback" form (and Contact Us). No identity required.
 *
 * A message that could not be kept is a 503, never a 201: the whole point of the durable store is that "sent" is
 * only ever said about a message that is saved. The reply is generic; what went wrong goes to the log.
 */
supportRouter.post("/feedback", feedbackRateLimit, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const message = trimmedOrNull(body.message, 2000);
  const categoryRaw = trimmedOrNull(body.category, 20);
  const category = categoryRaw && FEEDBACK_CATEGORIES.has(categoryRaw) ? (categoryRaw as FeedbackCategory) : null;
  if (!message || !category) {
    res.status(400).json({ error: "A message and a valid category (bug, suggestion, or other) are required" });
    return;
  }

  try {
    const record = await feedbackStore.add({
      category,
      message,
      email: trimmedOrNull(body.email, 200),
      submitterId: req.player?.playerId ?? null,
    });
    logger.info({ message: "Feedback submitted", module: "support", playerId: record.submitterId ?? undefined, category: record.category });
    res.status(201).json({ id: record.id });
  } catch (err) {
    logger.error({
      message: `Feedback could not be saved: ${err instanceof Error ? err.message : String(err)}`,
      module: "support",
    });
    res.status(503).json({ error: "We couldn't save your message right now. Please try again in a moment." });
  }
});
