import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";

/**
 * The feedback inbox (20261201000000) holds an email address and free text, so what matters most about it is not
 * that it stores rows but what happens to them afterwards: who can read them, when they go, and whether erasing a
 * person erases their messages. This runs the real migration on real PostgreSQL (embedded), never on production.
 */

const sql = (path: string) => readFile(new URL(`../../../../supabase/${path}`, import.meta.url), "utf8");
const MIGRATION = "migrations/20261201000000_feedback_inbox.sql";
const ROLLBACK = "rollbacks/20261201000000_feedback_inbox_rollback.sql";

let db: PGlite;

const exists = async (name: string): Promise<boolean> =>
  (await db.query<{ r: string | null }>(`select to_regclass('public.${name}')::text as r`)).rows[0]!.r !== null;

const functionExists = async (name: string): Promise<boolean> =>
  (await db.query("select 1 from pg_proc where proname = $1", [name])).rows.length > 0;

/** Run something as one of the database roles the app really uses, then put the role back. */
async function as<T>(role: string, work: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${role}`);
  try {
    return await work();
  } finally {
    await db.exec("reset role");
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
  `);
  await db.exec(await sql("migrations/20260818000000_progression_persistence.sql"));
  await db.exec("insert into public.player_identities (player_id, kind) values ('guest_a', 'guest'), ('guest_b', 'guest')");
  await db.exec(await sql(MIGRATION));
}, 60_000);

afterAll(async () => {
  await db?.close();
});

afterEach(async () => {
  await db.exec("reset role");
  // The rollback test removes the table on purpose, so there may be nothing left to empty.
  if (await exists("feedback_submissions")) await db.exec("delete from public.feedback_submissions");
});

describe("20261201000000 feedback inbox, on embedded PostgreSQL", () => {
  it("creates the table", async () => {
    expect(await exists("feedback_submissions")).toBe(true);
  });

  it("takes an anonymous submission and one tied to a player", async () => {
    await db.exec(`
      insert into public.feedback_submissions (category, message) values ('bug', 'No name on this one');
      insert into public.feedback_submissions (category, message, email, submitter_id)
        values ('suggestion', 'Add Carrom', 'a@example.test', 'guest_a');
    `);
    expect((await db.query("select * from public.feedback_submissions")).rows).toHaveLength(2);
  });

  it("refuses an unknown category, an empty or over-long message, and an over-long email", async () => {
    await expect(db.exec("insert into public.feedback_submissions (category, message) values ('praise', 'x')")).rejects.toThrow();
    await expect(db.exec("insert into public.feedback_submissions (category, message) values ('bug', '')")).rejects.toThrow();
    await expect(
      db.exec(`insert into public.feedback_submissions (category, message) values ('bug', '${"m".repeat(2001)}')`),
    ).rejects.toThrow();
    await expect(
      db.exec(`insert into public.feedback_submissions (category, message, email) values ('bug', 'x', '${"e".repeat(201)}')`),
    ).rejects.toThrow();
    // The longest the server will ever send is accepted.
    await db.exec(`insert into public.feedback_submissions (category, message, email) values ('bug', '${"m".repeat(2000)}', '${"e".repeat(200)}')`);
  });

  it("is invisible and unwritable from a browser: the public and signed-in roles get nothing at all", async () => {
    for (const role of ["anon", "authenticated"]) {
      await expect(as(role, () => db.query("select * from public.feedback_submissions")), `${role} read`).rejects.toThrow(/permission denied/i);
      await expect(
        as(role, () => db.exec("insert into public.feedback_submissions (category, message) values ('bug', 'x')")),
        `${role} write`,
      ).rejects.toThrow(/permission denied/i);
    }
  });

  it("lets the server add and read messages, but not edit or delete them directly", async () => {
    await as("service_role", async () => {
      await db.exec("insert into public.feedback_submissions (category, message) values ('other', 'hello')");
      expect((await db.query("select * from public.feedback_submissions")).rows).toHaveLength(1);
      await expect(db.exec("update public.feedback_submissions set message = 'edited'")).rejects.toThrow(/permission denied/i);
      await expect(db.exec("delete from public.feedback_submissions")).rejects.toThrow(/permission denied/i);
    });
  });

  it("forces row-level security on, as the project does for every server-only table", async () => {
    const { rows } = await db.query<{ relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      "select relrowsecurity, relforcerowsecurity from pg_class where oid = 'public.feedback_submissions'::regclass",
    );
    expect(rows[0]).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
  });
});

describe("erasing a person erases their messages", () => {
  it("is reached by the same foreign-key walk delete_account() uses to erase everything that cascades from an identity", async () => {
    // The exact selection from 20261031000000_member_account_erasure.sql.
    const { rows } = await db.query<{ child_table: string; child_column: string }>(`
      select c.conrelid::regclass::text as child_table, a.attname as child_column
        from pg_constraint c
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
       where c.contype = 'f'
         and c.confrelid = 'public.player_identities'::regclass
         and c.confdeltype = 'c'
         and array_length(c.conkey, 1) = 1`);
    expect(rows).toContainEqual({ child_table: "feedback_submissions", child_column: "submitter_id" });
  });

  it("removes a player's messages with them, and leaves everyone else's and the anonymous ones alone", async () => {
    await db.exec(`
      insert into public.feedback_submissions (category, message, email, submitter_id) values
        ('bug', 'from a', 'a@example.test', 'guest_a'),
        ('bug', 'from b', 'b@example.test', 'guest_b');
      insert into public.feedback_submissions (category, message) values ('other', 'anonymous');
      delete from public.player_identities where player_id = 'guest_a';
    `);
    const left = (await db.query<{ message: string }>("select message from public.feedback_submissions order by message")).rows;
    expect(left.map((r) => r.message)).toEqual(["anonymous", "from b"]);
    await db.exec("insert into public.player_identities (player_id, kind) values ('guest_a', 'guest')");
  });
});

describe("retention", () => {
  const seedAged = async (days: number, count = 1) => {
    for (let i = 0; i < count; i += 1) {
      await db.exec(
        `insert into public.feedback_submissions (category, message, created_at)
           values ('bug', 'aged ${days}d #${i}', now() - make_interval(days => ${days}))`,
      );
    }
  };
  const prune = (...args: number[]) =>
    as("service_role", async () => {
      const call = args.length === 0 ? "" : args.join(", ");
      return Number((await db.query<{ n: number }>(`select public.prune_expired_feedback(${call}) as n`)).rows[0]!.n);
    });

  it("removes what is older than the window and keeps the rest", async () => {
    await seedAged(400);
    await seedAged(364);
    await seedAged(0);
    expect(await prune(365)).toBe(1);
    expect((await db.query("select * from public.feedback_submissions")).rows).toHaveLength(2);
  });

  it("defaults to a year", async () => {
    await seedAged(366);
    await seedAged(300);
    expect(await prune()).toBe(1);
  });

  it("catches up on a backlog across several batches, so a missed day is not left behind", async () => {
    await seedAged(500, 12);
    expect(await prune(365, 5)).toBe(12);
    expect((await db.query("select * from public.feedback_submissions")).rows).toHaveLength(0);
  });

  it("refuses a retention or batch size that would delete nothing sensible", async () => {
    await expect(prune(0)).rejects.toThrow(/INVALID_RETENTION/);
    await expect(prune(365, 0)).rejects.toThrow(/INVALID_BATCH/);
  });

  it("cannot be run from a browser", async () => {
    for (const role of ["anon", "authenticated"]) {
      await expect(
        as(role, () => db.query("select public.prune_expired_feedback(1)")),
        role,
      ).rejects.toThrow(/permission denied/i);
    }
  });
});

describe("rollback and re-running", () => {
  it("is safe to apply twice", async () => {
    await expect(db.exec(await sql(MIGRATION))).resolves.not.toThrow();
  });

  it("is removed cleanly by the rollback, and the rollback is safe to run twice", async () => {
    await db.exec(await sql(ROLLBACK));
    expect(await exists("feedback_submissions")).toBe(false);
    expect(await functionExists("prune_expired_feedback")).toBe(false);
    expect(await exists("player_identities"), "players are untouched").toBe(true);
    await expect(db.exec(await sql(ROLLBACK))).resolves.not.toThrow();
  });
});
