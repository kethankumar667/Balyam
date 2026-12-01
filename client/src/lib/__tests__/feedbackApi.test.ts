import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const identity = vi.hoisted(() => ({
  peekPlayerCredential: vi.fn(),
  getPlayerCredential: vi.fn(),
  apiFetch: vi.fn(),
}));

vi.mock("../playerIdentity", () => identity);
vi.mock("../operationalApi", () => ({ operationalFetch: vi.fn() }));
vi.mock("../socket", () => ({ getApiBaseUrl: () => "https://api.test" }));

import { FeedbackClientError, submitFeedback } from "../feedbackApi";

const INPUT = { category: "bug", message: "The board froze.", email: "player@example.test" } as const;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("submitFeedback", () => {
  const fetchSpy = vi.fn();

  beforeEach(() => {
    identity.peekPlayerCredential.mockReset();
    identity.getPlayerCredential.mockReset();
    identity.apiFetch.mockReset();
    fetchSpy.mockReset();
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("does not create a guest account for someone who has none, because asking for help is not a reason to join", async () => {
    identity.peekPlayerCredential.mockReturnValue(null);
    fetchSpy.mockResolvedValue(jsonResponse(201, { id: "abc" }));

    await expect(submitFeedback(INPUT)).resolves.toEqual({ id: "abc" });

    expect(identity.getPlayerCredential).not.toHaveBeenCalled();
    expect(identity.apiFetch).not.toHaveBeenCalled();
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.test/api/support/feedback");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual(INPUT);
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it("still goes through the identity-aware fetch for someone who already has an identity, so the message is attributed", async () => {
    identity.peekPlayerCredential.mockReturnValue({ token: "t", playerId: "p" });
    identity.apiFetch.mockResolvedValue(jsonResponse(201, { id: "xyz" }));

    await expect(submitFeedback(INPUT)).resolves.toEqual({ id: "xyz" });

    expect(identity.apiFetch).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("reports the server's reason, with the status, when the request is refused", async () => {
    identity.peekPlayerCredential.mockReturnValue(null);
    fetchSpy.mockResolvedValue(jsonResponse(429, { error: "Too many requests" }));

    const failure = await submitFeedback(INPUT).catch((e: unknown) => e);

    expect(failure).toBeInstanceOf(FeedbackClientError);
    expect((failure as FeedbackClientError).status).toBe(429);
    expect((failure as FeedbackClientError).message).toBe("Too many requests");
  });
});
