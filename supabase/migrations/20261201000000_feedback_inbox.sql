-- ─────────────────────────────────────────────────────────────────────────────
-- Migration: 20261201000000_feedback_inbox.sql
-- Description: The feedback / contact inbox survives a restart.
--
-- ── What this fixes ───────────────────────────────────────────────────────
-- `POST /api/support/feedback` (the Feedback page and the Contact Us page both
-- file into it) held every message in server MEMORY. On Render's free plan the
-- server spins down when idle and restarts, which erased any message nobody had
-- read yet, while the player had been told it was sent. The reviews migration
-- (20260906000003) said this table would follow once it was needed: this is it.
--
-- ── What is kept, and for how long ────────────────────────────────────────
-- A message, a category, an optional email address the sender typed so we can
-- reply, and — when the sender had a player identity — which player. That is
-- personal data, so two rules come with it:
--
--   * RETENTION. `prune_expired_feedback()` removes everything older than a year
--     (the same window as Gang chat). The Node server calls it once a day
--     (FeedbackRetentionJob). It deletes "everything past the window", not "one
--     day's worth", so a missed run is caught up by the next one.
--
--   * ERASURE. `submitter_id` references the player identity ON DELETE CASCADE.
--     `delete_account()` (20261031000000) erases a person by deleting every row in
--     every table that cascades from their identity, read from the catalogue, so
--     this table is erased with them without that function being touched. A
--     submission with no player attached (an anonymous sender) is not linked to
--     anyone and goes only by retention.
--
-- ── Who can reach it ──────────────────────────────────────────────────────
-- Nobody from a browser. Same posture as `reviews`: row-level security forced on,
-- no policies, and the table grant — not the policy — is the real gate: the
-- public and signed-in roles get nothing, the server's service role may read and
-- add rows. It may NOT update or delete them directly; removal is the purge
-- function below, and messages are never edited.
--
-- Safe to run twice. Undo with rollbacks/20261201000000_feedback_inbox_rollback.sql.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.feedback_submissions (
  id            uuid primary key default gen_random_uuid(),
  category      text not null check (category in ('bug', 'suggestion', 'other')),
  -- The server keeps at most 2,000 characters (SupportController), and so does the form.
  message       text not null check (char_length(message) between 1 and 2000),
  email         text check (email is null or char_length(email) <= 200),
  -- Matches player_identities.player_id (text; guest ids are `guest_<hex>`). Null for an anonymous sender.
  submitter_id  text references public.player_identities (player_id) on delete cascade,
  created_at    timestamptz not null default now()
);

comment on table public.feedback_submissions is
  'Messages from the Feedback and Contact Us pages. Holds an email address and free text: removed by prune_expired_feedback() after a year, and with the player (submitter_id cascades) when they are erased. Server-mediated only.';

-- The admin inbox reads newest first; retention reads oldest first.
create index if not exists feedback_submissions_newest
  on public.feedback_submissions (created_at desc);

-- Erasing a player looks their rows up by this column.
create index if not exists feedback_submissions_by_submitter
  on public.feedback_submissions (submitter_id)
  where submitter_id is not null;

alter table public.feedback_submissions enable row level security;
alter table public.feedback_submissions force row level security;

revoke all on table public.feedback_submissions from public, anon, authenticated, service_role;
grant select, insert on table public.feedback_submissions to service_role;

-- Removes messages older than the retention window. Returns how many were deleted. Works in bounded batches so
-- a large backlog never holds one long lock; skip locked lets two server instances work on different rows
-- instead of waiting on each other.
create or replace function public.prune_expired_feedback(
  p_retention_days integer default 365,
  p_batch_size integer default 5000
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_cutoff timestamptz;
  v_batch integer;
  v_total integer := 0;
  v_doomed uuid[];
begin
  if p_retention_days is null or p_retention_days < 1 then
    raise exception 'INVALID_RETENTION: retention must be at least 1 day';
  end if;
  if p_batch_size is null or p_batch_size < 1 then
    raise exception 'INVALID_BATCH: batch size must be at least 1';
  end if;

  v_cutoff := clock_timestamp() - make_interval(days => p_retention_days);

  loop
    select coalesce(array_agg(id), array[]::uuid[]) into v_doomed
      from (
        select id from public.feedback_submissions
        where created_at < v_cutoff
        order by created_at
        limit p_batch_size
        for update skip locked
      ) batch;

    exit when coalesce(array_length(v_doomed, 1), 0) = 0;

    delete from public.feedback_submissions where id = any (v_doomed);
    get diagnostics v_batch = row_count;
    v_total := v_total + v_batch;

    exit when v_batch < p_batch_size;
  end loop;

  return v_total;
end;
$$;

revoke all on function public.prune_expired_feedback(integer, integer) from public, anon, authenticated;
grant execute on function public.prune_expired_feedback(integer, integer) to service_role;
