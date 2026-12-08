import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startTestServer, type TestServer } from "../../testing/httpTestServer.js";
import { createAdminFeedbackRouter } from "../AdminFeedbackController.js";
import { setFeedbackStore } from "../../support/SupportController.js";
import { InMemoryFeedbackRepository } from "../../persistence/InMemoryFeedbackRepository.js";
import { FeedbackStoreError, type FeedbackRepository } from "../../persistence/FeedbackRepository.js";

const OPS_KEY = "test-operational-key-0123456789";

let server: TestServer;
let originalSecret: string | undefined;

beforeEach(async () => {
  originalSecret = process.env.OPERATIONAL_SECRET;
  process.env.OPERATIONAL_SECRET = OPS_KEY;
  setFeedbackStore(new InMemoryFeedbackRepository());
  server = await startTestServer((app) => {
    app.use("/api/admin/feedback", createAdminFeedbackRouter());
  });
});

afterEach(async () => {
  await server.close();
  setFeedbackStore(new InMemoryFeedbackRepository());
  if (originalSecret === undefined) delete process.env.OPERATIONAL_SECRET;
  else process.env.OPERATIONAL_SECRET = originalSecret;
});

const asOperator = { headers: { "x-operational-key": OPS_KEY } };

describe("GET /api/admin/feedback", () => {
  it("is closed to anyone without operational credentials", async () => {
    const res = await server.request("/api/admin/feedback");
    expect(res.status).toBe(401);
  });

  it("lists the inbox newest first, with what the admin page reads", async () => {
    let now = 1_000;
    const store = new InMemoryFeedbackRepository({ now: () => now });
    for (const text of ["first", "second"]) {
      await store.add({ category: "bug", message: text, email: "p@example.test", submitterId: null });
      now += 1_000;
    }
    setFeedbackStore(store);

    const res = await server.request("/api/admin/feedback", asOperator);

    expect(res.status).toBe(200);
    const { submissions } = res.body as { submissions: Array<Record<string, unknown>> };
    expect(submissions.map((s) => s.message)).toEqual(["second", "first"]);
    expect(Object.keys(submissions[0]!).sort()).toEqual(["category", "createdAt", "email", "id", "message", "submitterId"]);
  });

  it("is never cached", async () => {
    const res = await server.request("/api/admin/feedback", asOperator);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("says so, rather than showing an empty inbox, when the store cannot be read", async () => {
    const broken: FeedbackRepository = {
      kind: "supabase",
      add: async () => { throw new FeedbackStoreError("x"); },
      list: async () => { throw new FeedbackStoreError('PostgREST 500 on feedback_submissions: {"detail":"SECRET-DB-DETAIL"}'); },
      purgeOlderThan: async () => 0,
      ping: async () => undefined,
    };
    setFeedbackStore(broken);

    const res = await server.request("/api/admin/feedback", asOperator);

    expect(res.status).toBe(503);
    expect(JSON.stringify(res.body)).not.toMatch(/SECRET-DB-DETAIL|PostgREST|feedback_submissions/);
    expect((res.body as { submissions?: unknown }).submissions).toBeUndefined();
  });
});
