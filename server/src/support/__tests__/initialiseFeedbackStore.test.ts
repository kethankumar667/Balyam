import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { feedbackStoreStatus, initialiseFeedbackStore } from "../feedbackStore.js";

const ENV_KEYS = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEY", "NODE_ENV"];
let saved: Record<string, string | undefined> = {};
const fetchSpy = vi.fn();

beforeEach(() => {
  saved = {};
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
  fetchSpy.mockReset();
  vi.stubGlobal("fetch", fetchSpy);
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
  vi.unstubAllGlobals();
});

const configured = () => {
  process.env.SUPABASE_URL = "https://db.example.test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "eyJ.service.key";
};

describe("initialiseFeedbackStore", () => {
  it("uses memory, and says so, when no database is configured (development)", async () => {
    const { store, status } = await initialiseFeedbackStore();
    expect(store.kind).toBe("memory");
    expect(status).toMatchObject({ kind: "memory", durable: false, reachable: true });
    expect(feedbackStoreStatus()).toMatchObject({ kind: "memory", durable: false });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("still starts in production with no database, rather than taking the whole app down over an inbox", async () => {
    process.env.NODE_ENV = "production";
    const { store, status } = await initialiseFeedbackStore();
    expect(store.kind).toBe("memory");
    expect(status.durable).toBe(false);
    expect(status.detail).toMatch(/lost|restart/i);
  });

  it("is durable when the database answers", async () => {
    configured();
    fetchSpy.mockResolvedValue(new Response("[]", { status: 200 }));

    const { store, status } = await initialiseFeedbackStore();

    expect(store.kind).toBe("supabase");
    expect(status).toMatchObject({ kind: "supabase", durable: true, reachable: true });
    expect(String((fetchSpy.mock.calls[0] as [string])[0])).toContain("/rest/v1/feedback_submissions");
  });

  it("stays on the database but reports it unreachable when the table is missing, so applying the migration needs no restart", async () => {
    configured();
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ code: "42P01", message: 'relation "public.feedback_submissions" does not exist' }), { status: 404 }));

    const { store, status } = await initialiseFeedbackStore();

    expect(store.kind).toBe("supabase");
    expect(status).toMatchObject({ kind: "supabase", durable: true, reachable: false });
    expect(status.detail).toMatch(/20261201000000_feedback_inbox/);
  });

  it("stays on the database but reports it unreachable when the database is down", async () => {
    configured();
    fetchSpy.mockRejectedValue(new TypeError("fetch failed"));

    const { store, status } = await initialiseFeedbackStore();

    expect(store.kind).toBe("supabase");
    expect(status.reachable).toBe(false);
  });

  it("never puts the key or database detail in the status that /health shows", async () => {
    configured();
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ message: "SECRET-DB-DETAIL" }), { status: 500 }));

    const { status } = await initialiseFeedbackStore();

    expect(JSON.stringify(status)).not.toMatch(/eyJ|SECRET-DB-DETAIL|db\.example\.test/);
  });
});
