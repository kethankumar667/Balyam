import React, { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Gamepad2,
  Home,
  Wrench,
  User,
  Shield,
  Lightbulb,
  MoreHorizontal,
  Check,
  Info,
  Lock,
  Clock,
  HelpCircle,
  ArrowRight,
  ChevronDown,
  CheckCircle2,
  Copy,
  Headphones,
  CheckCheck,
  Star,
} from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import { useAuthStore } from "../store/authStore";
import { HapticsManager } from "../services/HapticsManager";
import { BHALYAM_GAMES, isLocked } from "../components/bhalyam/data";
import { FeedbackClientError, submitFeedback } from "../lib/feedbackApi";
import {
  buildContactMessage,
  feedbackCategoryFor,
  referenceFromId,
  type HelpCategory,
} from "../lib/contactMessage";

interface CategoryCardMeta {
  id: HelpCategory;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconColor: string;
  badgeText?: string;
}

const CATEGORY_CARDS: CategoryCardMeta[] = [
  {
    id: "gameplay",
    title: "Game & Gameplay",
    subtitle: "Rules, scoring, turns, result issues and more.",
    icon: Gamepad2,
    iconBg: "bg-purple-100 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800/50",
    iconColor: "text-purple-600 dark:text-purple-400",
    badgeText: "High Priority",
  },
  {
    id: "lounges",
    title: "Lounges & Multiplayer",
    subtitle: "Room codes, joining, hosting, bots, reconnecting.",
    icon: Home,
    iconBg: "bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/50",
    iconColor: "text-emerald-600 dark:text-emerald-400",
  },
  {
    id: "technical",
    title: "Technical Problem",
    subtitle: "Loading, connection, errors, performance.",
    icon: Wrench,
    iconBg: "bg-sky-100 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/50",
    iconColor: "text-sky-600 dark:text-sky-400",
  },
  {
    id: "account",
    title: "Account & Profile",
    subtitle: "Profile, avatar, name, XP, achievements.",
    icon: User,
    iconBg: "bg-fuchsia-100 dark:bg-fuchsia-950/60 border border-fuchsia-200 dark:border-fuchsia-800/50",
    iconColor: "text-fuchsia-600 dark:text-fuchsia-400",
  },
  {
    id: "safety",
    title: "Safety & Community",
    subtitle: "Report players, cheating, harassment, spam.",
    icon: Shield,
    iconBg: "bg-rose-100 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/50",
    iconColor: "text-rose-600 dark:text-rose-400",
    badgeText: "Confidential",
  },
  {
    id: "feedback",
    title: "Feedback & Ideas",
    subtitle: "Share suggestions and improvements.",
    icon: Lightbulb,
    iconBg: "bg-yellow-100 dark:bg-yellow-950/60 border border-yellow-200 dark:border-yellow-800/50",
    iconColor: "text-yellow-600 dark:text-yellow-400",
  },
  {
    id: "other",
    title: "Something Else",
    subtitle: "Other questions or concerns.",
    icon: MoreHorizontal,
    iconBg: "bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/50",
    iconColor: "text-slate-600 dark:text-slate-400",
  },
];

/**
 * Read from the catalogue, so a new game appears here by itself and a removed one cannot linger. The value is the
 * display name because that is what goes into the message the team reads; the empty value means "not about a game".
 */
const GAMES_OPTIONS = BHALYAM_GAMES.filter((game) => !isLocked(game)).map((game) => ({
  value: game.title,
  label: game.title,
}));

/** The browser's `datetime-local` value for "right now", used as the latest time a problem can have happened. */
function nowForDateTimeInput(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

const EMAIL_SHAPE = /^\S+@\S+\.\S+$/;
const COPIED_FLASH_MS = 2000;

/** Turn whatever went wrong into a sentence for the player. The typed text is kept, so say so. */
function describeSendFailure(err: unknown): string {
  if (err instanceof FeedbackClientError) {
    if (err.status === 429) return "Too many messages have come from your network just now. Please try again in a little while.";
    if (err.status >= 400 && err.status < 500) return err.message;
    return "Our server couldn't take your message right now. What you wrote is still here, so please try again in a moment.";
  }
  return "We couldn't reach the server. Check your connection and try again. What you wrote is still here.";
}

const ISSUE_TYPES_BY_CATEGORY: Record<HelpCategory, string[]> = {
  gameplay: [
    "Incorrect result",
    "Turn skipped or timer expired early",
    "Valid move rejected",
    "Scoring discrepancy",
    "Game froze / stuck turn",
    "Bot move glitch",
    "Other gameplay issue",
  ],
  lounges: [
    "Cannot join room with valid code",
    "Disconnected from room / lost seat",
    "Room host disconnected / failover issue",
    "Bot seat invite issue",
    "Pass & Play screen stuck",
    "Other room issue",
  ],
  technical: [
    "High latency or reconnect loop",
    "Visual glitches / layout issue",
    "App failed to load or black screen",
    "Sound effects or haptics not working",
    "Other technical bug",
  ],
  account: [
    "XP points or level not updating",
    "Achievement not unlocked",
    "Cannot update display name or avatar",
    "Password reset email not received",
    "Login session expired unexpectedly",
    "Other account issue",
  ],
  safety: [
    "Report cheating or exploit abuse",
    "Report harassment, offensive name or chat",
    "Report voice chat abuse",
    "Unfair bot behavior",
    "Other safety concern",
  ],
  feedback: [
    "New game suggestion",
    "Feature improvement idea",
    "UI/UX enhancement request",
    "Audio / music request",
    "General praise & feedback",
  ],
  other: [
    "General inquiry",
    "Partnership / press request",
    "Accessibility request",
    "Other question",
  ],
};

export default function ContactUsPage() {
  const userEmail = useAuthStore((s) => s.email) || "";

  // Nothing is pre-filled except the account email, which is the player's own and can be changed.
  const [category, setCategory] = useState<HelpCategory>("gameplay");
  const [selectedGame, setSelectedGame] = useState("");
  const [issueType, setIssueType] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [matchId, setMatchId] = useState("");
  const [occurredAt, setOccurredAt] = useState("");
  const [email, setEmail] = useState(userEmail);
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedTicket, setCopiedTicket] = useState(false);
  const categoryRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const handleCategoryChange = (newCat: HelpCategory) => {
    HapticsManager.getInstance().subtle();
    setCategory(newCat);
    // The issue list belongs to the topic, so a choice made under the old topic no longer applies.
    setIssueType("");
  };

  const handleCategoryKeyDown = (e: React.KeyboardEvent, index: number) => {
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      nextIndex = (index + 1) % CATEGORY_CARDS.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      nextIndex = (index - 1 + CATEGORY_CARDS.length) % CATEGORY_CARDS.length;
    } else if (e.key === "Home") {
      e.preventDefault();
      nextIndex = 0;
    } else if (e.key === "End") {
      e.preventDefault();
      nextIndex = CATEGORY_CARDS.length - 1;
    }

    if (nextIndex !== null) {
      const nextCat = CATEGORY_CARDS[nextIndex];
      handleCategoryChange(nextCat.id);
      categoryRefs.current[nextIndex]?.focus();
    }
  };

  /** What is wrong with the form, as the sentence to show and the field to put the cursor in; null when it can be sent. */
  const findProblem = (): { message: string; fieldId: string } | null => {
    if (!issueType) return { message: "Please choose what went wrong.", fieldId: "contact-issue-type" };
    if (!summary.trim()) return { message: "Please add a short summary.", fieldId: "contact-summary" };
    if (!description.trim()) return { message: "Please describe the issue in a few words.", fieldId: "contact-description" };
    if (!EMAIL_SHAPE.test(email.trim())) {
      return { message: "Please enter an email address we can reply to.", fieldId: "contact-email" };
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const problem = findProblem();
    if (problem) {
      setSendError(problem.message);
      document.getElementById(problem.fieldId)?.focus();
      return;
    }

    HapticsManager.getInstance().subtle();
    setSendError(null);
    setIsSubmitting(true);
    try {
      const sentTo = email.trim();
      const { id } = await submitFeedback({
        category: feedbackCategoryFor(category),
        message: buildContactMessage({
          categoryTitle: CATEGORY_CARDS.find((card) => card.id === category)?.title ?? category,
          game: selectedGame,
          issueType,
          summary,
          description,
          roomCode,
          matchId,
          occurredAt,
        }),
        email: sentTo,
      });
      setSubmittedEmail(sentTo);
      setSubmittedTicket(referenceFromId(id));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      // The form is left exactly as it was, so a failed send costs the player nothing they typed.
      setSendError(describeSendFailure(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyTicket = async () => {
    if (!submittedTicket) return;
    HapticsManager.getInstance().subtle();
    try {
      await navigator.clipboard.writeText(submittedTicket);
    } catch {
      return; // Clipboard blocked: the code is on screen to read out or type.
    }
    setCopiedTicket(true);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopiedTicket(false), COPIED_FLASH_MS);
  };

  const handleSendAnother = () => {
    HapticsManager.getInstance().subtle();
    setSubmittedTicket(null);
    setSendError(null);
    setSelectedGame("");
    setIssueType("");
    setSummary("");
    setDescription("");
    setRoomCode("");
    setMatchId("");
    setOccurredAt("");
  };

  return (
    <AppLayout>
      <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#07090E] py-8 sm:py-12 px-4 sm:px-6 lg:px-8 text-slate-800 dark:text-slate-200 transition-colors">
        <div className="max-w-5xl mx-auto space-y-8 sm:space-y-10">
          {/* ── Breadcrumb Navigation ── */}
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium"
          >
            <Link
              to="/support"
              className="inline-flex min-h-[44px] items-center -my-3.5 hover:text-amber-600 dark:hover:text-amber-400 transition"
            >
              Help &amp; Support
            </Link>
            <span className="text-slate-300 dark:text-slate-700">&gt;</span>
            <span className="text-slate-900 dark:text-white font-semibold">
              Contact Us
            </span>
          </nav>

          {/* ── Hero Header & VIP Telemetry Bar ── */}
          <div className="relative p-6 sm:p-8 rounded-3xl border border-amber-500/20 dark:border-amber-500/15 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl shadow-xl overflow-hidden">
            <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl from-amber-500/10 via-orange-500/5 to-transparent rounded-full blur-3xl pointer-events-none" />

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
              <div className="space-y-3 text-left max-w-2xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs font-bold tracking-wide">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <Headphones className="w-3.5 h-3.5" />
                  <span>VIP Lounge Helpdesk</span>
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                  Contact BHALYAM <span className="text-[#EA580C]">Support</span>
                </h1>

                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                  We're here to help you get back to playing.
                </p>

                {/* Telemetry Chips */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold border border-slate-200/60 dark:border-slate-700/60">
                    Replies come to your email
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold border border-slate-200/60 dark:border-slate-700/60">
                    A room code helps us find your match
                  </span>
                </div>
              </div>

              {/* 3D Envelope & Paper Plane Hero Illustration */}
              <div className="hidden sm:flex items-center justify-center shrink-0 w-48 h-36 relative select-none">
                <HeroEnvelopeIllustration />
              </div>
            </div>
          </div>

          {submittedTicket ? (
            /* ── Success Screen (Double-Bezel Luxury Receipt) ── */
            <div className="relative p-8 sm:p-12 rounded-3xl border border-amber-500/25 dark:border-amber-500/20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl text-center max-w-xl mx-auto space-y-6">
              <div className="w-18 h-18 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center shadow-inner">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <div role="status" aria-live="polite" className="space-y-2">
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                  Message sent
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium leading-relaxed max-w-md mx-auto">
                  Your message has been logged for the BHALYAM team. We will reply to{" "}
                  <strong className="text-slate-900 dark:text-white font-bold break-all">{submittedEmail}</strong>. Quote the
                  reference below if you write to us again.
                </p>
              </div>

              {/* Reference ID Ticket Card */}
              <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-4 max-w-sm mx-auto shadow-sm">
                <div className="text-left">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-amber-700 dark:text-amber-300 block">
                    Reference
                  </span>
                  <p className="font-mono text-lg font-black text-slate-900 dark:text-white tracking-wider">
                    {submittedTicket}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyTicket}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-amber-500/10 hover:border-amber-500/40 transition cursor-pointer flex items-center gap-1.5 text-xs font-bold focus-visible:outline-2 focus-visible:outline-amber-500 min-h-[44px]"
                  title="Copy reference code"
                  aria-label="Copy reference code"
                >
                  {copiedTicket ? (
                    <>
                      <CheckCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-emerald-700 dark:text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleSendAnother}
                  className="w-full sm:w-auto px-6 py-3 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer min-h-[44px] flex items-center justify-center focus-visible:outline-2 focus-visible:outline-amber-500"
                >
                  Send another message
                </button>
                <Link
                  to="/"
                  onClick={() => HapticsManager.getInstance().subtle()}
                  className="w-full sm:w-auto px-6 py-3 rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs shadow-md hover:shadow-lg transition min-h-[44px] flex items-center justify-center focus-visible:outline-2 focus-visible:outline-amber-500"
                >
                  Return to Lounge
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-10">
              {/* ── STEP 1: What can we help you with? ── */}
              <div className="space-y-4 text-left">
                <div className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[#EA580C] dark:text-amber-400 flex items-center justify-center text-xs font-black shrink-0 shadow-xs">
                    1
                  </span>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      What can we help you with?
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Select the area that best describes your inquiry.
                    </p>
                  </div>
                </div>

                {/* 8 Topic Cards Grid (4 columns on Desktop) */}
                <div
                  role="radiogroup"
                  aria-label="Help categories"
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
                >
                  {CATEGORY_CARDS.map((cat, index) => {
                    const Icon = cat.icon;
                    const isSelected = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        ref={(el) => {
                          categoryRefs.current[index] = el;
                        }}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        tabIndex={isSelected ? 0 : -1}
                        aria-label={`${cat.title}: ${cat.subtitle}`}
                        onClick={() => handleCategoryChange(cat.id)}
                        onKeyDown={(e) => handleCategoryKeyDown(e, index)}
                        className={`p-5 rounded-2xl border text-left transition-all duration-200 cursor-pointer relative overflow-hidden flex flex-col justify-between min-h-[148px] focus-visible:outline-2 focus-visible:outline-amber-500 ${
                          isSelected
                            ? "bg-white dark:bg-slate-900 border-[#EA580C] ring-2 ring-[#EA580C]/25 shadow-lg scale-[1.01]"
                            : "bg-white/80 dark:bg-slate-900/80 border-slate-200/80 dark:border-slate-800 hover:border-amber-500/40 hover:bg-white dark:hover:bg-slate-900 hover:shadow-md"
                        }`}
                      >
                        {/* Selected Checkmark Badge */}
                        {isSelected && (
                          <div className="absolute top-3.5 right-3.5 w-5 h-5 rounded-full bg-[#EA580C] text-white flex items-center justify-center shadow-xs">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </div>
                        )}

                        <div className="space-y-3">
                          <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center ${cat.iconBg} ${cat.iconColor} shadow-inner`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                                {cat.title}
                              </h3>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-normal">
                              {cat.subtitle}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ── STEP 2: Tell us more about the issue ── */}
              <div className="space-y-6 text-left">
                <div className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[#EA580C] dark:text-amber-400 flex items-center justify-center text-xs font-black shrink-0 shadow-xs">
                    2
                  </span>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      Tell us more about the issue
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Provide details so our game engineers can investigate match logs.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  {/* Left Column: Form Inputs (~66%) */}
                  <div className="lg:col-span-8 space-y-5 p-6 sm:p-8 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl shadow-lg">
                    {/* Row 1: Game Dropdown & What Went Wrong */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="contact-game"
                          className="text-xs font-bold text-slate-700 dark:text-slate-300"
                        >
                          Game (if applicable)
                        </label>
                        <div className="relative">
                          <select
                            id="contact-game"
                            value={selectedGame}
                            onChange={(e) => {
                              HapticsManager.getInstance().subtle();
                              setSelectedGame(e.target.value);
                            }}
                            className="w-full appearance-none bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 pr-8 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C] focus-visible:outline-2 focus-visible:outline-amber-500 shadow-2xs font-medium min-h-[44px]"
                          >
                            <option value="">Not about a specific game</option>
                            {GAMES_OPTIONS.map((g) => (
                              <option key={g.value} value={g.value}>
                                {g.label}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="contact-issue-type"
                          className="text-xs font-bold text-slate-700 dark:text-slate-300"
                        >
                          What went wrong?
                        </label>
                        <div className="relative">
                          <select
                            id="contact-issue-type"
                            required
                            aria-required="true"
                            value={issueType}
                            onChange={(e) => {
                              HapticsManager.getInstance().subtle();
                              setIssueType(e.target.value);
                            }}
                            className="w-full appearance-none bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 pr-8 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C] focus-visible:outline-2 focus-visible:outline-amber-500 shadow-2xs font-medium min-h-[44px]"
                          >
                            <option value="" disabled>
                              Choose one
                            </option>
                            {(ISSUE_TYPES_BY_CATEGORY[category] || []).map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>
                    </div>

                    {/* Row 2: Short summary */}
                    <div className="space-y-1.5">
                      <label
                        htmlFor="contact-summary"
                        className="text-xs font-bold text-slate-700 dark:text-slate-300"
                      >
                        Short summary
                      </label>
                      <input
                        id="contact-summary"
                        type="text"
                        required
                        maxLength={120}
                        placeholder="Score was incorrect at the end of the match"
                        value={summary}
                        onChange={(e) => setSummary(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C] focus-visible:outline-2 focus-visible:outline-amber-500 shadow-2xs font-medium min-h-[44px]"
                      />
                    </div>

                    {/* Row 3: Describe the issue in detail */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="contact-description"
                          className="text-xs font-bold text-slate-700 dark:text-slate-300"
                        >
                          Describe the issue in detail
                        </label>
                      </div>
                      <div className="relative">
                        <textarea
                          id="contact-description"
                          required
                          rows={4}
                          maxLength={1000}
                          placeholder="We played a 5 over match. My last ball was counted as 4 runs, but the final result showed 3 runs. Attaching a screenshot."
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 pb-7 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C] focus-visible:outline-2 focus-visible:outline-amber-500 shadow-2xs font-medium leading-relaxed resize-y min-h-[110px]"
                        />
                        <span className="text-[10px] font-mono text-slate-400 absolute right-3 bottom-2">
                          {description.length}/1000
                        </span>
                      </div>
                    </div>

                    {/* Row 4: Match / Room details (optional) */}
                    <div className="space-y-2.5">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                        Match / Room details <span className="text-slate-400 font-normal">(optional)</span>
                      </span>

                      {/* Info callout strip */}
                      <div className="flex items-center gap-2.5 p-3 rounded-xl bg-sky-500/10 border border-sky-500/20 text-xs text-sky-800 dark:text-sky-300 font-medium">
                        <Info className="w-4 h-4 text-sky-500 shrink-0" />
                        <span>
                          These details help us investigate faster. You can find them in match summary.
                        </span>
                      </div>

                      {/* 3 Fields Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <label
                            htmlFor="contact-room-code"
                            className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block"
                          >
                            Room Code
                          </label>
                          <input
                            id="contact-room-code"
                            type="text"
                            maxLength={12}
                            autoComplete="off"
                            placeholder="AB12CD"
                            value={roomCode}
                            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                            className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 uppercase font-mono font-medium focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C] focus-visible:outline-2 focus-visible:outline-amber-500 min-h-[44px]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="contact-match-id"
                            className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block"
                          >
                            Match ID
                          </label>
                          <input
                            id="contact-match-id"
                            type="text"
                            maxLength={40}
                            autoComplete="off"
                            placeholder="HC-8F42K"
                            value={matchId}
                            onChange={(e) => setMatchId(e.target.value.toUpperCase())}
                            className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 uppercase font-mono font-medium focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C] focus-visible:outline-2 focus-visible:outline-amber-500 min-h-[44px]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="contact-date-time"
                            className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block"
                          >
                            Date &amp; Time
                          </label>
                          <input
                            id="contact-date-time"
                            type="datetime-local"
                            max={nowForDateTimeInput()}
                            value={occurredAt}
                            onChange={(e) => setOccurredAt(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C] focus-visible:outline-2 focus-visible:outline-amber-500 min-h-[44px]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Row 5: No attachments — there is no upload endpoint, so say so instead of faking one */}
                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60 text-xs text-slate-600 dark:text-slate-300 font-medium">
                      <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Screenshots can't be attached here. Describe what you saw, and add the room code above if you
                        have it. That is usually enough for us to find the match.
                      </span>
                    </div>

                    {/* Row 6: Your email */}
                    <div className="space-y-1">
                      <label
                        htmlFor="contact-email"
                        className="text-xs font-bold text-slate-700 dark:text-slate-300"
                      >
                        Your email
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        autoComplete="email"
                        maxLength={200}
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C] focus-visible:outline-2 focus-visible:outline-amber-500 shadow-2xs font-medium min-h-[44px]"
                      />
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                        We'll use this email to reply to you.
                      </p>
                    </div>

                    {/* Submit Button */}
                    <div className="pt-2 space-y-3">
                      {sendError && (
                        <p
                          role="alert"
                          className="text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/25 p-3 rounded-xl"
                        >
                          {sendError}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        aria-busy={isSubmitting}
                        className="inline-flex items-center justify-center gap-2 bg-[#EA580C] hover:bg-[#C2410C] active:scale-95 disabled:opacity-50 text-white font-bold px-8 py-3 rounded-full text-xs sm:text-sm shadow-md hover:shadow-lg transition min-h-[44px] cursor-pointer focus:outline-none focus-visible:outline-2 focus-visible:outline-amber-500"
                      >
                        <span>{isSubmitting ? "Submitting..." : "Send Support Request"}</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>

                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>
                          Please don't include passwords, OTPs, payment details or other sensitive information.
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Sticky Double-Bezel Sidebar (~34%) */}
                  <div className="lg:col-span-4 space-y-4">
                    {/* Card 1: What happens next? */}
                    <div className="p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl shadow-lg space-y-4 text-left">
                      <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-xs sm:text-sm">
                        <Star className="w-4 h-4 text-amber-500" />
                        <span>What happens next?</span>
                      </div>

                      {/* Step Timeline */}
                      <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-amber-500/20 dark:before:bg-amber-500/15">
                        {/* Step 1 */}
                        <div className="relative space-y-0.5">
                          <span className="absolute -left-6 top-0.5 w-4 h-4 rounded-full border border-amber-500 bg-amber-500 text-white flex items-center justify-center text-[9px] font-bold">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                            We receive your request
                          </h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug font-normal">
                            We'll review the details you have shared.
                          </p>
                        </div>

                        {/* Step 2 */}
                        <div className="relative space-y-0.5">
                          <span className="absolute -left-6 top-0.5 w-4 h-4 rounded-full border border-amber-500 bg-white dark:bg-slate-900 flex items-center justify-center text-[9px] font-bold text-amber-600 dark:text-amber-400">
                            2
                          </span>
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                            Our team investigates
                          </h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug font-normal">
                            We may contact you if we need more information.
                          </p>
                        </div>

                        {/* Step 3 */}
                        <div className="relative space-y-0.5">
                          <span className="absolute -left-6 top-0.5 w-4 h-4 rounded-full border border-amber-500 bg-white dark:bg-slate-900 flex items-center justify-center text-[9px] font-bold text-amber-600 dark:text-amber-400">
                            3
                          </span>
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                            We get back to you
                          </h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug font-normal">
                            You'll receive a reply on your email as soon as possible.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Card 2: Support hours */}
                    <div className="p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl shadow-lg space-y-2 text-left">
                      <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-xs sm:text-sm">
                        <Clock className="w-4 h-4 text-amber-500" />
                        <span>Support hours</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                        Our support team is available
                      </p>
                      <div className="space-y-0.5 pt-1">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          Monday to Sunday
                        </p>
                        <p className="text-xs font-bold text-amber-600 dark:text-amber-400 font-mono">
                          9:00 AM – 9:00 PM (IST)
                        </p>
                      </div>
                    </div>

                    {/* Card 3: Still need help? */}
                    <div className="p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl shadow-lg space-y-3 text-left">
                      <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-xs sm:text-sm">
                        <HelpCircle className="w-4 h-4 text-amber-500" />
                        <span>Still need help?</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-normal leading-relaxed">
                        Explore FAQs or search for answers before contacting us.
                      </p>
                      <div className="pt-1">
                        <Link
                          to="/support"
                          onClick={() => HapticsManager.getInstance().subtle()}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full border border-[#EA580C] text-[#EA580C] hover:bg-orange-50 dark:hover:bg-orange-950/40 text-xs font-bold transition min-h-[44px] focus-visible:outline-2 focus-visible:outline-amber-500"
                        >
                          <span>Browse FAQs</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

/** 3D Envelope & Paper Plane Hero Illustration matching reference image */
function HeroEnvelopeIllustration() {
  return (
    <svg viewBox="0 0 160 120" className="w-full h-full" fill="none" aria-hidden>
      {/* Background Stars */}
      <text x="140" y="80" fill="#F59E0B" fontSize="14" fontWeight="bold">✦</text>
      <text x="30" y="25" fill="#F59E0B" fontSize="10" opacity="0.6">✦</text>

      {/* Dotted Trajectory for Plane */}
      <path
        d="M95 65 C 110 50, 115 35, 135 25"
        stroke="#F59E0B"
        strokeWidth="1.5"
        strokeDasharray="2 3"
        fill="none"
        opacity="0.5"
      />

      {/* Dotted Trajectory for Bubble */}
      <path
        d="M45 40 C 35 45, 25 50, 20 60"
        stroke="#F59E0B"
        strokeWidth="1.5"
        strokeDasharray="2 3"
        fill="none"
        opacity="0.5"
      />

      {/* Letter Paper inside Envelope */}
      <rect
        x="42"
        y="12"
        width="66"
        height="50"
        rx="4"
        fill="#FAF5EE"
        stroke="#E8DFC8"
        strokeWidth="1.5"
      />
      <line x1="50" y1="22" x2="76" y2="22" stroke="#EA580C" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="50" y1="30" x2="98" y2="30" stroke="#E2D9C8" strokeWidth="2" strokeLinecap="round" />
      <line x1="50" y1="38" x2="92" y2="38" stroke="#E2D9C8" strokeWidth="2" strokeLinecap="round" />
      <line x1="50" y1="46" x2="70" y2="46" stroke="#E2D9C8" strokeWidth="2" strokeLinecap="round" />

      {/* Open Amber Envelope Body */}
      <path
        d="M25 45 L75 80 L125 45 L125 92 C125 96 121 100 116 100 L34 100 C29 100 25 96 25 92 Z"
        fill="#78350F"
        className="dark:fill-[#271E0B]"
      />
      {/* Front Fold */}
      <path
        d="M25 45 L75 80 L125 45 L75 100 Z"
        fill="#B45309"
      />
      <path
        d="M25 100 L75 80 L125 100 Z"
        fill="#92400E"
      />

      {/* Speech Bubble (Left) */}
      <g transform="translate(10, 45)">
        <circle cx="16" cy="16" r="14" fill="#EA580C" />
        <path d="M8 24 L4 32 L16 28 Z" fill="#EA580C" />
        <circle cx="10" cy="16" r="1.5" fill="white" />
        <circle cx="16" cy="16" r="1.5" fill="white" />
        <circle cx="22" cy="16" r="1.5" fill="white" />
      </g>

      {/* Floating Sphere (Top Right) */}
      <circle cx="130" cy="22" r="7" fill="#F59E0B" />
      <circle cx="128" cy="20" r="2" fill="white" opacity="0.6" />

      {/* Golden Flying Paper Airplane (Top Right) */}
      <g transform="translate(125, 10) rotate(15)">
        <path d="M22 2 L2 14 L11 16 L13 22 L22 2 Z" fill="#F59E0B" />
        <path d="M22 2 L11 16 L13 22 Z" fill="#D97706" />
        <path d="M22 2 L2 14 L11 16 Z" fill="#FBBF24" />
      </g>
    </svg>
  );
}
