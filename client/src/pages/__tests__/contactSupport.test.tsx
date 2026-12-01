import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import React from "react";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import ContactUsPage from "../ContactUsPage";
import * as feedbackApi from "../../lib/feedbackApi";
import { useAuthStore } from "../../store/authStore";

const SAVED_ID = "1a2b3c4d-5e6f-4a1b-8c9d-0e1f2a3b4c5d";

function renderPage() {
  return render(
    <BrowserRouter>
      <ContactUsPage />
    </BrowserRouter>,
  );
}

function field(label: string): HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement {
  return screen.getByLabelText(label) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
}

function fill(label: string, value: string) {
  fireEvent.change(field(label), { target: { value } });
}

/** A complete, valid form: the topic card's default plus the four things that are required. */
function fillValidForm() {
  fill("What went wrong?", "Incorrect result");
  fill("Short summary", "Turn timer expired early");
  fill("Describe the issue in detail", "It auto-passed my turn with fifteen seconds left.");
  fill("Your email", "player@example.test");
}

function send() {
  fireEvent.click(screen.getByRole("button", { name: /Send Support Request/i }));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAuthStore.setState({ email: null });
});

describe("ContactUsPage / layout", () => {
  it("renders 8 help categories, 2-step layout, and sidebar cards", () => {
    renderPage();

    expect(screen.getByText("We're here to help you get back to playing.")).toBeDefined();

    expect(screen.getByText("What can we help you with?")).toBeDefined();
    expect(screen.getByText("Game & Gameplay")).toBeDefined();
    expect(screen.getByText("Lounges & Multiplayer")).toBeDefined();
    expect(screen.getByText("Technical Problem")).toBeDefined();
    expect(screen.getByText("Account & Profile")).toBeDefined();
    expect(screen.queryByText("Tournaments")).toBeNull();
    expect(screen.getByText("Safety & Community")).toBeDefined();
    expect(screen.getByText("Feedback & Ideas")).toBeDefined();
    expect(screen.getByText("Something Else")).toBeDefined();

    expect(screen.getByText("Tell us more about the issue")).toBeDefined();
    expect(screen.getByPlaceholderText("Score was incorrect at the end of the match")).toBeDefined();
    expect(screen.getByPlaceholderText("you@example.com")).toBeDefined();

    expect(screen.getByText("What happens next?")).toBeDefined();
    expect(screen.getByText("Support hours")).toBeDefined();
    expect(screen.getByText("Still need help?")).toBeDefined();
  });

  it("makes no claim about response times or team size that nothing backs up", () => {
    renderPage();
    expect(screen.queryByText(/Avg Response/i)).toBeNull();
    expect(screen.queryByText(/Dedicated Human Team/i)).toBeNull();
    expect(screen.queryByText(/16\+ Games/i)).toBeNull();
  });

  it("does not pretend to take attachments, because the server has nowhere to put them", () => {
    const { container } = renderPage();
    expect(container.querySelector('input[type="file"]')).toBeNull();
    expect(screen.getByText(/Screenshots can't be attached here/i)).toBeDefined();
  });

  it("offers the real catalogue of games, not a stale list", () => {
    renderPage();
    const options = Array.from((field("Game (if applicable)") as HTMLSelectElement).options).map((o) => o.text);
    expect(options[0]).toBe("Not about a specific game");
    expect(options).toContain("Hand Cricket");
    expect(options).toContain("Ludo");
  });
});

describe("ContactUsPage / starts empty", () => {
  it("shows no demo data in any field", () => {
    renderPage();
    expect((field("Short summary") as HTMLInputElement).value).toBe("");
    expect((field("Describe the issue in detail") as HTMLTextAreaElement).value).toBe("");
    expect((field("Room Code") as HTMLInputElement).value).toBe("");
    expect((field("Match ID") as HTMLInputElement).value).toBe("");
    expect((field("What went wrong?") as HTMLSelectElement).value).toBe("");
    expect((field("Your email") as HTMLInputElement).value).toBe("");
    expect(document.body.textContent).not.toMatch(/ROOM-7X29|HC-8F42K|kethan@example\.com/);
  });

  it("fills in only the signed-in player's own email", () => {
    useAuthStore.setState({ email: "member@example.test" });
    renderPage();
    expect((field("Your email") as HTMLInputElement).value).toBe("member@example.test");
  });
});

const spyOnSubmit = () => vi.spyOn(feedbackApi, "submitFeedback").mockResolvedValue({ id: SAVED_ID });

describe("ContactUsPage / what is required", () => {
  let submit: ReturnType<typeof spyOnSubmit>;
  beforeEach(() => {
    submit = spyOnSubmit();
  });

  it("sends nothing and says what is missing, one thing at a time", () => {
    renderPage();

    send();
    expect(screen.getByRole("alert").textContent).toMatch(/choose what went wrong/i);

    fill("What went wrong?", "Incorrect result");
    send();
    expect(screen.getByRole("alert").textContent).toMatch(/short summary/i);

    fill("Short summary", "   ");
    send();
    expect(screen.getByRole("alert").textContent).toMatch(/short summary/i);

    fill("Short summary", "Timer");
    send();
    expect(screen.getByRole("alert").textContent).toMatch(/describe the issue/i);

    fill("Describe the issue in detail", "It skipped me.");
    send();
    expect(screen.getByRole("alert").textContent).toMatch(/email address/i);

    fill("Your email", "not-an-email");
    send();
    expect(screen.getByRole("alert").textContent).toMatch(/email address/i);

    expect(submit).not.toHaveBeenCalled();
  });

  it("puts the cursor in the field that needs attention", () => {
    renderPage();
    send();
    expect(document.activeElement).toBe(field("What went wrong?"));
  });
});

describe("ContactUsPage / sending", () => {
  it("files the message in the inbox the team reads, and shows the id of the record that was really saved", async () => {
    const submit = vi.spyOn(feedbackApi, "submitFeedback").mockResolvedValue({ id: SAVED_ID });
    renderPage();
    fill("Game (if applicable)", "Rummy");
    fill("Room Code", "ab12cd");
    fillValidForm();
    send();

    await waitFor(() => expect(screen.getByText("Message sent")).toBeDefined());

    expect(submit).toHaveBeenCalledTimes(1);
    const sent = submit.mock.calls[0]![0];
    expect(sent.category).toBe("bug");
    expect(sent.email).toBe("player@example.test");
    expect(sent.message).toContain("[Contact form] Game & Gameplay: Incorrect result");
    expect(sent.message).toContain("Summary: Turn timer expired early");
    expect(sent.message).toContain("Game: Rummy");
    expect(sent.message).toContain("Room: AB12CD");
    expect(sent.message).toContain("It auto-passed my turn with fifteen seconds left.");

    expect(screen.getByText("BHY-1A2B3C4D")).toBeDefined();
    expect(screen.getByText("player@example.test")).toBeDefined();
    expect(document.body.textContent).not.toMatch(/within 24 hours|telemetry/i);
  });

  it("files an idea as a suggestion", async () => {
    const submit = vi.spyOn(feedbackApi, "submitFeedback").mockResolvedValue({ id: SAVED_ID });
    renderPage();
    fireEvent.click(screen.getByRole("radio", { name: /Feedback & Ideas/i }));
    fill("What went wrong?", "New game suggestion");
    fill("Short summary", "Add Carrom");
    fill("Describe the issue in detail", "Please bring it back.");
    fill("Your email", "player@example.test");
    send();

    await waitFor(() => expect(submit).toHaveBeenCalled());
    expect(submit.mock.calls[0]![0].category).toBe("suggestion");
  });

  it("clears the issue when the topic changes, because the list of issues belongs to the topic", () => {
    renderPage();
    fill("What went wrong?", "Incorrect result");
    fireEvent.click(screen.getByRole("radio", { name: /Technical Problem/i }));
    expect((field("What went wrong?") as HTMLSelectElement).value).toBe("");
  });

  it("sends once, however many times the button is pressed while it is working", async () => {
    let finish: (value: { id: string }) => void = () => {};
    const submit = vi.spyOn(feedbackApi, "submitFeedback").mockImplementation(
      () => new Promise((resolve) => { finish = resolve; }),
    );
    renderPage();
    fillValidForm();

    const button = screen.getByRole("button", { name: /Send Support Request/i });
    const form = button.closest("form")!;
    fireEvent.click(button);
    fireEvent.click(button);
    // A form submitted some other way (Enter in a field) goes round the disabled button, so the handler guards too.
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /Submitting/i }).hasAttribute("disabled")).toBe(true);

    finish({ id: SAVED_ID });
    await waitFor(() => expect(screen.getByText("Message sent")).toBeDefined());
  });

  it("starts a fresh message without losing the email", async () => {
    vi.spyOn(feedbackApi, "submitFeedback").mockResolvedValue({ id: SAVED_ID });
    renderPage();
    fillValidForm();
    send();
    await waitFor(() => expect(screen.getByText("Message sent")).toBeDefined());

    fireEvent.click(screen.getByRole("button", { name: /Send another message/i }));

    expect((field("Short summary") as HTMLInputElement).value).toBe("");
    expect((field("Describe the issue in detail") as HTMLTextAreaElement).value).toBe("");
    expect((field("What went wrong?") as HTMLSelectElement).value).toBe("");
    expect((field("Your email") as HTMLInputElement).value).toBe("player@example.test");
  });
});

describe("ContactUsPage / when sending fails", () => {
  it("says so, keeps everything the player typed, and does not show a reference", async () => {
    vi.spyOn(feedbackApi, "submitFeedback").mockRejectedValue(new feedbackApi.FeedbackClientError(500, "boom"));
    renderPage();
    fillValidForm();
    send();

    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/still here/i));

    expect((field("Short summary") as HTMLInputElement).value).toBe("Turn timer expired early");
    expect((field("Describe the issue in detail") as HTMLTextAreaElement).value).toMatch(/fifteen seconds/);
    expect(screen.queryByText("Message sent")).toBeNull();
    expect(document.body.textContent).not.toMatch(/BHY-/);
    expect(screen.getByRole("button", { name: /Send Support Request/i }).hasAttribute("disabled")).toBe(false);
  });

  it("explains a rate limit in plain words", async () => {
    vi.spyOn(feedbackApi, "submitFeedback").mockRejectedValue(new feedbackApi.FeedbackClientError(429, "Too many requests"));
    renderPage();
    fillValidForm();
    send();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/try again in a little while/i));
  });

  it("passes on the server's own reason when it refuses the message", async () => {
    vi.spyOn(feedbackApi, "submitFeedback").mockRejectedValue(new feedbackApi.FeedbackClientError(400, "A message is required"));
    renderPage();
    fillValidForm();
    send();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("A message is required"));
  });

  it("explains a lost connection", async () => {
    vi.spyOn(feedbackApi, "submitFeedback").mockRejectedValue(new TypeError("Failed to fetch"));
    renderPage();
    fillValidForm();
    send();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/couldn't reach the server/i));
  });
});

describe("ContactUsPage / copying the reference", () => {
  async function reachSuccess() {
    vi.spyOn(feedbackApi, "submitFeedback").mockResolvedValue({ id: SAVED_ID });
    renderPage();
    fillValidForm();
    send();
    await waitFor(() => expect(screen.getByText("Message sent")).toBeDefined());
  }

  it("confirms the copy", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    await reachSuccess();

    fireEvent.click(screen.getByRole("button", { name: /Copy reference code/i }));

    await waitFor(() => expect(screen.getByText("Copied")).toBeDefined());
    expect(writeText).toHaveBeenCalledWith("BHY-1A2B3C4D");
    vi.unstubAllGlobals();
  });

  it("does not break when the browser blocks the clipboard, because the code is on screen", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
    await reachSuccess();

    fireEvent.click(screen.getByRole("button", { name: /Copy reference code/i }));

    await waitFor(() => expect(screen.getByText("BHY-1A2B3C4D")).toBeDefined());
    expect(screen.queryByText("Copied")).toBeNull();
    vi.unstubAllGlobals();
  });
});
