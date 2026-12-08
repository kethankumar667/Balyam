-- Undoes 20261201000000_feedback_inbox.sql.
--
-- WARNING: this DESTROYS every stored feedback and contact message. There is nothing else to restore them
-- from, because before this migration they lived only in server memory. Take a copy first if any matter:
--   copy (select * from public.feedback_submissions) to stdout with csv header;
--
-- The server copes with the table being gone: saving a message answers 503 ("try again") and the form keeps
-- what the player typed, so rolling back never makes the app report a message as sent when it was not.
--
-- Safe to run twice.

drop function if exists public.prune_expired_feedback(integer, integer);
drop table if exists public.feedback_submissions;
