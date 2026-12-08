/**
 * 30-Day Daily Login Streak Store
 *
 * Client state management for daily streak progress, claim mutations,
 * countdown timers (measured on the server's clock, not the phone's), and celebration overlays.
 */

import { create } from "zustand";
import {
  type DailyStreakState,
  type DailyStreakClaimResult,
} from "@shared/streak-types";
import { apiJson } from "../lib/playerIdentity";
import { refreshCurrentWallet } from "../hooks/useEconomy";

/**
 * How far the server's clock is ahead of this device's (negative when the device is ahead), taken from the moment a
 * state arrived. A phone's clock can be minutes out, and every target here is a time on the SERVER's clock, so a
 * countdown measured against the bare `Date.now()` is wrong by exactly that much. A state with no `serverNow`
 * (an older server) gives 0, which is the old behaviour.
 */
export function clockOffsetFor(state: Pick<DailyStreakState, "serverNow">): number {
  return typeof state.serverNow === "number" ? state.serverNow - Date.now() : 0;
}

/** Time left to a server-clock target, as HH:MM:SS. `clockOffsetMs` is `clockOffsetFor` of the state it came from. */
export function formatTimeRemaining(nextResetAt: number, clockOffsetMs = 0): string {
  const diffMs = Math.max(0, nextResetAt - (Date.now() + clockOffsetMs));
  const totalSeconds = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");

  return `${hh}:${mm}:${ss}`;
}

export type StreakModalView = "reward" | "journey";

export interface StreakStore {
  state: DailyStreakState | null;
  isOpen: boolean;
  viewMode: StreakModalView;
  isLoading: boolean;
  loadError: string | null;
  isClaiming: boolean;
  latestClaimResult: DailyStreakClaimResult | null;
  showCelebration: boolean;
  timeUntilReset: string;
  /** Server clock minus this device's clock when the current state arrived (see `clockOffsetFor`). */
  clockOffsetMs: number;
  hasAutoOpenedInSession: boolean;

  fetchStreak: () => Promise<void>;
  claimToday: () => Promise<DailyStreakClaimResult | null>;
  openModal: (targetView?: StreakModalView) => void;
  openClaimModal: () => void;
  openExpeditionModal: () => void;
  closeModal: () => void;
  setViewMode: (viewMode: StreakModalView) => void;
  clearCelebration: () => void;
  updateTimeRemaining: () => void;
  setDismissed: () => void;
  resetTransientState: () => void;
}

/**
 * The refresh when a countdown reaches zero is guarded twice: one request at a time, and not again for a few
 * seconds when the server says it is not time yet (the two clocks can disagree by a moment). Without the guard
 * the once-a-second tick would ask once a second.
 */
const EXPIRY_REFRESH_COOLDOWN_MS = 5_000;
let expiryRefreshInFlight = false;
let lastExpiryRefreshAt = 0;

export const useStreakStore = create<StreakStore>((set, get) => ({
  state: null,
  isOpen: false,
  viewMode: "journey",
  isLoading: false,
  loadError: null,
  isClaiming: false,
  latestClaimResult: null,
  showCelebration: false,
  timeUntilReset: "24:00:00",
  clockOffsetMs: 0,
  hasAutoOpenedInSession: false,

  updateTimeRemaining: () => {
    const { state: current, clockOffsetMs } = get();
    if (!current?.nextResetAt) return;
    set({ timeUntilReset: formatTimeRemaining(current.nextResetAt, clockOffsetMs) });

    // At zero the card is stale: a locked reward has just opened, or a streak has just lapsed. Left alone it would
    // sit at 00:00:00 saying "Next reward in" until something else happened to reload it.
    if (current.nextResetAt - (Date.now() + clockOffsetMs) > 0) return;
    if (expiryRefreshInFlight || Date.now() - lastExpiryRefreshAt < EXPIRY_REFRESH_COOLDOWN_MS) return;
    expiryRefreshInFlight = true;
    lastExpiryRefreshAt = Date.now();
    void (async () => {
      try {
        // Quiet on purpose: no loading flag, so the card the player is looking at is not covered by a spinner.
        const data = await apiJson<DailyStreakState>("/api/streak");
        if (data) {
          const offset = clockOffsetFor(data);
          set({ state: data, clockOffsetMs: offset, timeUntilReset: formatTimeRemaining(data.nextResetAt, offset) });
        }
      } catch {
        // Keep what is on screen; the cooldown lets the next tick try again.
      } finally {
        expiryRefreshInFlight = false;
      }
    })();
  },

  fetchStreak: async () => {
    set({ isLoading: true, loadError: null });
    try {
      const data = await apiJson<DailyStreakState>("/api/streak");
      if (data) {
        const offset = clockOffsetFor(data);
        set({
          state: data,
          clockOffsetMs: offset,
          timeUntilReset: formatTimeRemaining(data.nextResetAt, offset),
        });
      } else {
        set({ loadError: "Couldn't load your expedition. Please try again." });
      }
    } finally {
      set({ isLoading: false });
    }
  },

  claimToday: async () => {
    const { isClaiming, state } = get();
    if (isClaiming || !state || !state.isClaimableToday) return null;

    set({ isClaiming: true });
    try {
      // No body: the server derives its own day + dedup key from the
      // authenticated caller. A client-supplied idempotency key used to be
      // honored here, which let concurrent claims (each with a fresh key)
      // race past the daily limit and get credited more than once.
      const result = await apiJson<DailyStreakClaimResult>("/api/streak/claim", {
        method: "POST",
      });

      if (result && result.success) {
        const offset = clockOffsetFor(result.updatedState);
        set({
          state: result.updatedState,
          latestClaimResult: result,
          showCelebration: true,
          hasAutoOpenedInSession: true,
          clockOffsetMs: offset,
          timeUntilReset: formatTimeRemaining(result.updatedState.nextResetAt, offset),
        });
        void refreshCurrentWallet();
        return result;
      }

      if (result && !result.success) {
        const offset = clockOffsetFor(result.updatedState);
        set({
          state: result.updatedState,
          latestClaimResult: result,
          clockOffsetMs: offset,
          timeUntilReset: formatTimeRemaining(result.updatedState.nextResetAt, offset),
        });
        return result;
      }

      return null;
    } finally {
      set({ isClaiming: false });
    }
  },

  openModal: (targetView?: StreakModalView) => {
    const resolvedView = targetView ?? "journey";
    set({ isOpen: true, viewMode: resolvedView });
    void get().fetchStreak();
  },

  openClaimModal: () => {
    get().openModal("journey");
  },

  openExpeditionModal: () => {
    get().openModal("journey");
  },

  closeModal: () => {
    set({ isOpen: false, hasAutoOpenedInSession: true });
  },

  setViewMode: (viewMode: StreakModalView) => {
    set({ viewMode });
  },

  clearCelebration: () => {
    set({ showCelebration: false, latestClaimResult: null });
  },

  setDismissed: () => {
    set({ hasAutoOpenedInSession: true });
  },

  resetTransientState: () => {
    // A new account must not inherit the old one's pending refresh or its cooldown.
    expiryRefreshInFlight = false;
    lastExpiryRefreshAt = 0;
    set({
      state: null,
      isOpen: false,
      viewMode: "journey",
      isLoading: false,
      loadError: null,
      isClaiming: false,
      latestClaimResult: null,
      showCelebration: false,
      clockOffsetMs: 0,
      hasAutoOpenedInSession: false,
    });
  },
}));
