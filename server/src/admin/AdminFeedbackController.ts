import { Router, type Request, type Response } from "express";
import { logger } from "../lib/logger.js";
import { requireOperationalAuth } from "../security/operationalAuth.js";
import { getFeedbackStore } from "../support/SupportController.js";

/** The inbox page shows the newest this many. The store is durable now, so it can hold far more than a page needs. */
const ADMIN_LIST_LIMIT = 500;

/**
 * Read-only admin view of the feedback inbox (`POST /api/support/feedback`).
 *
 * No moderation actions here, deliberately — feedback is an inbox an
 * operator reads, not public-facing content, unlike `AdminReviewsController`
 * routes exposed from `ReviewsController.ts`'s `createAdminReviewsRouter`,
 * which approve/reject/feature. Same gate as every other admin router:
 * `requireOperationalAuth` (`server/src/security/operationalAuth.ts`), same
 * boundary as `AdminUsersController.ts`, not a new one.
 */
export function createAdminFeedbackRouter(): Router {
  const router = Router();

  router.use(requireOperationalAuth);
  router.use((_req: Request, res: Response, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  router.get("/", async (_req: Request, res: Response) => {
    try {
      // Newest first, from the store itself.
      const submissions = await getFeedbackStore().list(ADMIN_LIST_LIMIT);
      res.json({ submissions });
    } catch (err) {
      // An inbox that could not be read must not look like an empty one.
      logger.error({
        message: `Admin feedback inbox could not be read: ${err instanceof Error ? err.message : String(err)}`,
        module: "support",
      });
      res.status(503).json({ error: "The feedback inbox could not be read right now." });
    }
  });

  return router;
}
