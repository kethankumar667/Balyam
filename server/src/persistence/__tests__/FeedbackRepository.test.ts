import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InMemoryFeedbackRepository } from "../InMemoryFeedbackRepository.js";
import { SupabaseFeedbackRepository } from "../SupabaseFeedbackRepository.js";
import { FeedbackStoreError, type NewFeedback } from "../FeedbackRepository.js";

const DAY = 86_400_000;

const message = (overrides: Partial<NewFeedback> = {}): NewFeedback => ({
  category: "bug",
  message: "The dice animation flickers.",
  email: "player@example.test",
  submitterId: "guest_a",
  ...overrides,
});

describe("InMemoryFeedbackRepository", () => {
  it("keeps what it is given and says what it saved", async () => {
    const repo = new InMemoryFeedbackRepository({ now: () => 5_000 });
    const saved = await repo.add(message());
    expect(saved).toMatchObject({ category: "bug", message: "The dice animation flickers.", email: "player@example.test", submitterId: "guest_a", createdAt: 5_000 });
    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("lists the newest first, and no more than asked for", async () => {
    let now = 1_000;
    const repo = new InMemoryFeedbackRepository({ now: () => now });
    for (const text of ["first", "second", "third"]) {
      await repo.add(message({ message: text }));
      now += 1_000;
    }
    expect((await repo.list(10)).map((r) => r.message)).toEqual(["third", "second", "first"]);
    expect((await repo.list(2)).map((r) => r.message)).toEqual(["third", "second"]);
  });

  it("holds a bounded number, dropping the oldest, so an anonymous caller cannot grow it without limit", async () => {
    let now = 0;
    const repo = new InMemoryFeedbackRepository({ now: () => (now += 1), maxRecords: 3 });
    for (const text of ["a", "b", "c", "d"]) await repo.add(message({ message: text }));
    expect((await repo.list(10)).map((r) => r.message)).toEqual(["d", "c", "b"]);
  });

  it("removes what is older than the retention window and reports how many", async () => {
    let now = 0;
    const repo = new InMemoryFeedbackRepository({ now: () => now });
    now = 0;
    await repo.add(message({ message: "old" }));
    now = 400 * DAY;
    await repo.add(message({ message: "new" }));
    expect(await repo.purgeOlderThan(365)).toBe(1);
    expect((await repo.list(10)).map((r) => r.message)).toEqual(["new"]);
  });

  it("is reachable", async () => {
    await expect(new InMemoryFeedbackRepository().ping()).resolves.toBeUndefined();
  });

  it("says it is not durable", () => {
    expect(new InMemoryFeedbackRepository().kind).toBe("memory");
  });
});

describe("SupabaseFeedbackRepository", () => {
  const fetchSpy = vi.fn();
  const repo = () => new SupabaseFeedbackRepository({ url: "https://db.example.test", serviceKey: "eyJ.service.key", timeoutMs: 5_000 });
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const row = (overrides: Record<string, unknown> = {}) => ({
    id: "11111111-1111-4111-8111-111111111111",
    category: "bug",
    message: "The dice animation flickers.",
    email: "player@example.test",
    submitter_id: "guest_a",
    created_at: "2026-12-01T10:00:00.000Z",
    ...overrides,
  });

  beforeEach(() => {
    fetchSpy.mockReset();
    vi.stubGlobal("fetch", fetchSpy);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("says it is durable", () => {
    expect(repo().kind).toBe("supabase");
  });

  it("inserts a row into the inbox table and returns what the database saved", async () => {
    fetchSpy.mockResolvedValue(reply(201, [row()]));

    const saved = await repo().add(message());

    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://db.example.test/rest/v1/feedback_submissions");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual([
      { category: "bug", message: "The dice animation flickers.", email: "player@example.test", submitter_id: "guest_a" },
    ]);
    expect(saved).toEqual({
      id: "11111111-1111-4111-8111-111111111111",
      category: "bug",
      message: "The dice animation flickers.",
      email: "player@example.test",
      submitterId: "guest_a",
      createdAt: Date.parse("2026-12-01T10:00:00.000Z"),
    });
  });

  it("keeps the message when the sender's identity row is missing, filing it unattributed rather than losing it", async () => {
    fetchSpy
      .mockResolvedValueOnce(
        reply(409, {
          code: "23503",
          message: 'insert or update on table "feedback_submissions" violates foreign key constraint "feedback_submissions_submitter_id_fkey"',
        }),
      )
      .mockResolvedValueOnce(reply(201, [row({ submitter_id: null })]));

    const saved = await repo().add(message());

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String((fetchSpy.mock.calls[1] as [string, RequestInit])[1].body))[0].submitter_id).toBeNull();
    expect(saved.submitterId).toBeNull();
  });

  it("does not retry a failure that has nothing to do with the sender, and says the save failed", async () => {
    fetchSpy.mockResolvedValue(reply(500, { message: "boom" }));
    await expect(repo().add(message())).rejects.toBeInstanceOf(FeedbackStoreError);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("reports a missing table (migration not applied) as a failed save, never as a success", async () => {
    fetchSpy.mockResolvedValue(reply(404, { code: "42P01", message: 'relation "public.feedback_submissions" does not exist' }));
    await expect(repo().add(message())).rejects.toBeInstanceOf(FeedbackStoreError);
  });

  it("reports an unreachable database as a failed save", async () => {
    fetchSpy.mockRejectedValue(new TypeError("fetch failed"));
    await expect(repo().add(message())).rejects.toBeInstanceOf(FeedbackStoreError);
  });

  it("refuses an insert that returns no row, rather than pretending it saved", async () => {
    fetchSpy.mockResolvedValue(reply(201, []));
    await expect(repo().add(message())).rejects.toBeInstanceOf(FeedbackStoreError);
  });

  it("lists newest first with a limit, and maps rows to records", async () => {
    fetchSpy.mockResolvedValue(reply(200, [row()]));

    const records = await repo().list(250);

    const [url] = fetchSpy.mock.calls[0] as [string];
    expect(url).toContain("/rest/v1/feedback_submissions?");
    expect(url).toContain("order=created_at.desc");
    expect(url).toContain("limit=250");
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ category: "bug", submitterId: "guest_a", createdAt: Date.parse("2026-12-01T10:00:00.000Z") });
  });

  it("caps what it will ask for in one go", async () => {
    fetchSpy.mockResolvedValue(reply(200, []));
    await repo().list(1_000_000);
    expect(String((fetchSpy.mock.calls[0] as [string])[0])).toContain("limit=1000");
  });

  it("fails loudly when the inbox cannot be read, rather than showing an empty one", async () => {
    fetchSpy.mockResolvedValue(reply(500, { message: "down" }));
    await expect(repo().list(10)).rejects.toBeInstanceOf(FeedbackStoreError);
  });

  it("purges through the database function and returns its count", async () => {
    fetchSpy.mockResolvedValue(reply(200, 7));

    const removed = await repo().purgeOlderThan(365);

    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://db.example.test/rest/v1/rpc/prune_expired_feedback");
    expect(JSON.parse(String(init.body))).toEqual({ p_retention_days: 365 });
    expect(removed).toBe(7);
  });

  it("answers a ping by reading one row", async () => {
    fetchSpy.mockResolvedValue(reply(200, []));
    await expect(repo().ping()).resolves.toBeUndefined();
    expect(String((fetchSpy.mock.calls[0] as [string])[0])).toContain("limit=1");
  });
});
