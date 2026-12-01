import { describe, expect, it } from "vitest";
import {
  buildContactMessage,
  feedbackCategoryFor,
  referenceFromId,
  type HelpCategory,
} from "../contactMessage";

const BASE = {
  categoryTitle: "Game & Gameplay",
  game: "Hand Cricket",
  issueType: "Incorrect result",
  summary: "Score was wrong",
  description: "The last ball counted as 4 runs but the result said 3.",
  roomCode: "",
  matchId: "",
  occurredAt: "",
};

describe("feedbackCategoryFor", () => {
  it("files every help topic under one of the inbox's three categories", () => {
    const expected: Record<HelpCategory, "bug" | "suggestion" | "other"> = {
      gameplay: "bug",
      lounges: "bug",
      technical: "bug",
      account: "bug",
      feedback: "suggestion",
      safety: "other",
      other: "other",
    };
    for (const [topic, category] of Object.entries(expected)) {
      expect(feedbackCategoryFor(topic as HelpCategory), topic).toBe(category);
    }
  });
});

describe("buildContactMessage", () => {
  it("leads with the topic and issue so an admin can triage from the first line", () => {
    const message = buildContactMessage(BASE);
    expect(message.split("\n")[0]).toBe("[Contact form] Game & Gameplay: Incorrect result");
  });

  it("carries the summary and the description", () => {
    const message = buildContactMessage(BASE);
    expect(message).toContain("Summary: Score was wrong");
    expect(message).toContain(BASE.description);
  });

  it("leaves out optional details that were not given, rather than printing blanks", () => {
    const message = buildContactMessage({ ...BASE, game: "" });
    expect(message).not.toMatch(/Game:/);
    expect(message).not.toMatch(/Room:/);
    expect(message).not.toMatch(/Match ID:/);
    expect(message).not.toMatch(/When:/);
  });

  it("includes the optional details that were given", () => {
    const message = buildContactMessage({
      ...BASE,
      roomCode: "  ab12cd ",
      matchId: " hc-8f42k ",
      occurredAt: "2026-11-30T21:30",
    });
    expect(message).toContain("Game: Hand Cricket");
    expect(message).toContain("Room: AB12CD");
    expect(message).toContain("Match ID: HC-8F42K");
    expect(message).toContain("When: 2026-11-30T21:30");
  });

  it("never exceeds the 2,000 characters the server keeps, whatever is pasted", () => {
    const message = buildContactMessage({ ...BASE, summary: "s".repeat(500), description: "d".repeat(5000) });
    expect(message.length).toBeLessThanOrEqual(2000);
  });

  it("keeps the whole description when the form's own limits are respected", () => {
    const description = "d".repeat(1000);
    const message = buildContactMessage({ ...BASE, summary: "s".repeat(120), description });
    expect(message).toContain(description);
  });
});

describe("referenceFromId", () => {
  it("shows a short code taken from the saved record's own id", () => {
    expect(referenceFromId("1a2b3c4d-5e6f-4a1b-8c9d-0e1f2a3b4c5d")).toBe("BHY-1A2B3C4D");
  });

  it("is stable, so the player and the team read out the same code", () => {
    const id = "9f8e7d6c-0000-4000-8000-000000000000";
    expect(referenceFromId(id)).toBe(referenceFromId(id));
  });

  it("copes with an id that is not a uuid", () => {
    expect(referenceFromId("fb1")).toBe("BHY-FB1");
  });
});
