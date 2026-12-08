/**
 * Where the feedback / contact inbox lives.
 *
 * The inbox takes messages from the Feedback and Contact Us pages. It used to be a module-level array in
 * `SupportController`, which meant every message nobody had read yet was lost whenever the server restarted
 * (on Render's free plan, whenever it spun down), after the player had been told it was sent. This is the same
 * repository-plus-boot-chooser shape the reviews already use, for the same reason.
 */

export type FeedbackCategory = "bug" | "suggestion" | "other";

export interface FeedbackRecord {
  id: string;
  category: FeedbackCategory;
  message: string;
  /** What the sender typed so we can reply; null when they gave none. */
  email: string | null;
  /** The player who sent it, when they had an identity; null for an anonymous sender. */
  submitterId: string | null;
  /** Epoch milliseconds. */
  createdAt: number;
}

/** A message on its way in: the store decides the id and the time. */
export type NewFeedback = Omit<FeedbackRecord, "id" | "createdAt">;

/**
 * The store could not do what was asked. The text can carry database detail, so it is for the server log only:
 * a caller turns this into a generic answer before anything reaches a response body.
 */
export class FeedbackStoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FeedbackStoreError";
  }
}

export interface FeedbackRepository {
  readonly kind: "memory" | "supabase";
  /** Saves a message and returns it as saved. Throws `FeedbackStoreError` if it could not be kept. */
  add(input: NewFeedback): Promise<FeedbackRecord>;
  /** Newest first. Throws `FeedbackStoreError` rather than returning an empty list it could not read. */
  list(limit: number): Promise<FeedbackRecord[]>;
  /** Removes messages older than this many days and returns how many went. */
  purgeOlderThan(retentionDays: number): Promise<number>;
  /** Resolves when the store can be reached. */
  ping(): Promise<void>;
}
