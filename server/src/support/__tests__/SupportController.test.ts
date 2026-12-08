import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { startTestServer, type TestServer } from "../../testing/httpTestServer.js";
import {
  supportRouter,
  _allCommunityReports,
  _allSupportTickets,
  getFeedbackStore,
  setFeedbackStore,
} from "../SupportController.js";
import { InMemoryFeedbackRepository } from "../../persistence/InMemoryFeedbackRepository.js";
import { FeedbackStoreError, type FeedbackRepository } from "../../persistence/FeedbackRepository.js";

/**
 * `/reports` and `/tickets` accept fully anonymous submissions by design
 * (see this router's own header comment) — `/feedback` (Reviews & Testimonials
 * V1) is built to the same stance, so its test is written the same shape.
 */

let server: TestServer;

beforeEach(async () => {
  setFeedbackStore(new InMemoryFeedbackRepository());
  server = await startTestServer((app) => {
    app.use("/api/support", supportRouter);
  });
});

afterEach(async () => {
  await server.close();
  setFeedbackStore(new InMemoryFeedbackRepository());
});

/** A store that cannot keep anything, and whose error text must never reach a response. */
function failingStore(): FeedbackRepository {
  const fail = async (): Promise<never> => {
    throw new FeedbackStoreError('PostgREST 500 on feedback_submissions: {"detail":"SECRET-DB-DETAIL"}');
  };
  return { kind: "supabase", add: fail, list: fail, purgeOlderThan: fail, ping: fail };
}

describe("POST /api/support/reports", () => {
  it("accepts an anonymous submission and returns a ticket id", async () => {
    const res = await server.request("/api/support/reports", {
      method: "POST",
      body: JSON.stringify({ details: "Someone was rude in chat." }),
    });
    expect(res.status).toBe(201);
    const body = res.body as { ticket: string };
    expect(body.ticket).toMatch(/^BHAL-REP-\d{6}$/);
    expect(_allCommunityReports().some((r) => r.ticket === body.ticket)).toBe(true);
  });

  it("400s when details are missing", async () => {
    const res = await server.request("/api/support/reports", { method: "POST", body: JSON.stringify({}) });
    expect(res.status).toBe(400);
  });

  it("security regression: 429s once the per-IP rate limit is exhausted (previously unauthenticated and unbounded)", async () => {
    let lastStatus = 0;
    for (let i = 0; i < 11; i++) {
      const res = await server.request("/api/support/reports", {
        method: "POST",
        body: JSON.stringify({ details: `Report ${i}` }),
      });
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });
});

describe("POST /api/support/tickets", () => {
  it("accepts an anonymous submission and returns a ticket id", async () => {
    const res = await server.request("/api/support/tickets", {
      method: "POST",
      body: JSON.stringify({ email: "player@example.com", message: "I need help with my account." }),
    });
    expect(res.status).toBe(201);
    const body = res.body as { ticket: string };
    expect(body.ticket).toMatch(/^BHAL-TKT-\d{6}$/);
    expect(_allSupportTickets().some((t) => t.ticket === body.ticket)).toBe(true);
  });

  it("security regression: 429s once the per-IP rate limit is exhausted (previously unauthenticated and unbounded)", async () => {
    let lastStatus = 0;
    for (let i = 0; i < 11; i++) {
      const res = await server.request("/api/support/tickets", {
        method: "POST",
        body: JSON.stringify({ email: "player@example.com", message: `Ticket ${i}` }),
      });
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });
});

describe("POST /api/support/feedback", () => {
  it("accepts an anonymous bug report", async () => {
    const res = await server.request("/api/support/feedback", {
      method: "POST",
      body: JSON.stringify({ category: "bug", message: "The dice animation flickers." }),
    });
    expect(res.status).toBe(201);
    const body = res.body as { id: string };
    expect((await getFeedbackStore().list(10)).some((f) => f.id === body.id)).toBe(true);
  });

  it("keeps the email the sender typed, and files an anonymous message against nobody", async () => {
    const res = await server.request("/api/support/feedback", {
      method: "POST",
      body: JSON.stringify({ category: "suggestion", message: "Add Carrom", email: "  player@example.test " }),
    });
    expect(res.status).toBe(201);
    const [saved] = await getFeedbackStore().list(1);
    expect(saved).toMatchObject({ category: "suggestion", message: "Add Carrom", email: "player@example.test", submitterId: null });
  });

  it("files a message against the player who sent it, so erasing that player erases it", async () => {
    const attributed = await startTestServer((app) => {
      app.use((req, _res, next) => {
        (req as unknown as { player: { playerId: string } }).player = { playerId: "guest_abc123" };
        next();
      });
      app.use("/api/support", supportRouter);
    });
    try {
      const res = await attributed.request("/api/support/feedback", {
        method: "POST",
        body: JSON.stringify({ category: "bug", message: "Frozen board" }),
      });
      expect(res.status).toBe(201);
      expect((await getFeedbackStore().list(1))[0]!.submitterId).toBe("guest_abc123");
    } finally {
      await attributed.close();
    }
  });

  it("answers 503 and never claims the message was saved when the store cannot keep it", async () => {
    setFeedbackStore(failingStore());
    const res = await server.request("/api/support/feedback", {
      method: "POST",
      body: JSON.stringify({ category: "bug", message: "Frozen board" }),
    });
    expect(res.status).toBe(503);
    const body = res.body as { error?: string; id?: string };
    expect(body.id).toBeUndefined();
    expect(body.error).toMatch(/try again/i);
  });

  it("does not leak database detail in that 503", async () => {
    setFeedbackStore(failingStore());
    const res = await server.request("/api/support/feedback", {
      method: "POST",
      body: JSON.stringify({ category: "bug", message: "Frozen board" }),
    });
    expect(JSON.stringify(res.body)).not.toMatch(/SECRET-DB-DETAIL|PostgREST|feedback_submissions/);
  });

  it("400s when the category is not bug/suggestion/other", async () => {
    const res = await server.request("/api/support/feedback", {
      method: "POST",
      body: JSON.stringify({ category: "praise", message: "Love the app!" }),
    });
    expect(res.status).toBe(400);
  });

  it("400s when the message is missing", async () => {
    const res = await server.request("/api/support/feedback", {
      method: "POST",
      body: JSON.stringify({ category: "suggestion" }),
    });
    expect(res.status).toBe(400);
  });

  it("429s once the per-IP rate limit is exhausted", async () => {
    let lastStatus = 0;
    for (let i = 0; i < 11; i++) {
      const res = await server.request("/api/support/feedback", {
        method: "POST",
        body: JSON.stringify({ category: "other", message: `Message ${i}` }),
      });
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });
});
