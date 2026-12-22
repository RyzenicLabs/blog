---
title: "Versioned migrations: how runners track schema, seed data and backfills"
description: "How migration runners decide what to apply, why reference data and backfills belong in the same history, and where the model breaks."
tags:
  - "databases"
  - "migrations"
  - "schema-evolution"
  - "prisma"
  - "android"
coverAlt: "Numbered migration files V6 to V8 flow into a file cabinet, which feeds a history ledger with V3 to V5 ticked and V6 still pending."
coverMotif: "layers"
author: akhila
aiDrafted: true
draft: false
topic: databases
date: 2026-12-22
---

A database outlives every build of the code that talks to it, so its shape has to change in place, on every copy, in the same order. Versioned migrations solve this with an ordered list of change scripts plus a ledger inside the database recording which ones already ran. The ledger is the whole trick: once you understand what it records and what it cannot know, schema changes, seed data and backfills all follow the same rules.

## Every copy of the database must replay the same history

The problem is drift between many copies of one schema. Production, staging, each developer's laptop and every phone with your app installed hold a database created at some point in the past. Each one needs to reach the current shape without losing data, and none of them can be rebuilt from scratch.

"Apply the latest schema" does not work, because the target state alone does not say how to get there. Renaming a column and dropping one then adding another produce the same final schema but very different data. A migration history keeps the path, not just the destination, so each copy walks the same steps from wherever it is.

The same argument covers data. A dropdown's option list, a default currency, a row the application expects to exist at startup: if the code depends on it, it is part of the schema in every practical sense. Hardcoding it in application code splits one fact across two release mechanisms. Shipping it as a numbered migration puts it in the same ordered, audited history as the table it lives in.

## The runner diffs files on disk against a ledger in the database

A migration runner is a small loop. It lists the migration files it knows about, reads the history table, computes the difference, and applies what is missing in order, recording each success.

![Migration runner flow: files V1 to V9 and a history table showing V1 to V5 feed the runner, which has three outcomes: apply V6 to V9 in order with a checksum each, raise an error when an applied file was edited, or halt when a step fails](./diagrams/runner-loop.png)

Flyway describes the behaviour plainly: with scripts up to version 9 and a database at version 5, it runs 6 through 9 in sequence, and if the database is already at 9 nothing happens. That makes `migrate` safe to run on every deploy. The tools differ mostly in where they keep the ledger:

- **Flyway** keeps a schema history table recording which migrations ran, when, by whom, whether they succeeded, and a checksum of each file.
- **Prisma Migrate** treats the `prisma/migrations` folder as the source of truth and uses a `_prisma_migrations` table to check whether each migration was run, deleted after being applied, or changed after being applied.
- **Room** on Android stores a single integer version in the SQLite file and requires a `Migration(from, to)` path for every step between the version on the device and the one in the new build.

### Checksums make history append-only

The checksum is what turns "a folder of SQL files" into a history. After applying a file, the runner stores a hash of its contents; a later mismatch means someone edited a migration that already ran somewhere. Flyway's [validate documentation](https://documentation.red-gate.com/fd/validate-277578898.html) spells it out: it stores a CRC32 checksum for each SQL migration when it runs, and validation fails if names, types or checksums differ from the local files. Prisma's `migrate deploy` instead warns that migrations "have been modified since they were applied".

This is deliberate. An edited migration means databases created before and after the edit took different paths, and their schemas may differ in ways nobody can see. The rule is simple: **never edit an applied migration; write a new one.**

### Room checks the shape, not only the number

Room adds a second check. After running migrations it validates the resulting tables against the schema the compiled entities expect, so a migration that "succeeds" but leaves a column with the wrong type crashes at open instead of corrupting data later. If no path exists from the device's version, Room throws `IllegalStateException` unless you opt into `fallbackToDestructiveMigration()`, which deletes all data in the tables.

```kotlin
val MIGRATION_3_4 = object : Migration(3, 4) {
    override fun migrate(db: SupportSQLiteDatabase) {
        db.execSQL("ALTER TABLE contact ADD COLUMN display_name TEXT NOT NULL DEFAULT ''")
        db.execSQL("UPDATE contact SET display_name = first_name || ' ' || last_name")
    }
}
```

This uses the Room 2.x `SupportSQLiteDatabase` signature. Newer Room releases built on the androidx.sqlite driver API pass a `SQLiteConnection` to `migrate()` instead; the SQL statements stay the same.

The column and its backfill ship in one step, because on a phone there is no operator to run a script afterwards. Room's exported schema JSON files, committed to version control, let `MigrationTestHelper` create a database at version 3, insert rows with raw SQL, run the migration and validate both schema and data.

### Seed data belongs in a migration, not a seed script

Reference data the application cannot run without should be an ordinary versioned migration. Seed scripts are a different tool: Prisma's `prisma db seed` runs only when invoked explicitly, and is aimed at re-creating development data after resets. Production databases never see it unless someone remembers to run it.

```sql
-- V12__shipping_options.sql
INSERT INTO shipping_option (code, label, sort_order) VALUES
  ('std', 'Standard', 1),
  ('exp', 'Express',  2)
ON CONFLICT (code) DO NOTHING;
```

Key the rows by a stable natural code, not a generated id, so later migrations and application code can reference them. `ON CONFLICT DO NOTHING` makes the script safe on a database where someone already inserted the rows by hand.

## Partial failures and edited history are where it breaks

The ledger records outcomes, not intentions, and the gap between the two is where most incidents happen.

### A half-applied migration blocks everything after it

If a migration fails midway and the database does not roll the DDL back, the schema is left between two versions. Prisma's documentation walks through exactly this case: a table and column were created, then a unique constraint failed. Until the failed row is resolved, further `migrate deploy` runs are impossible.

Recovery is manual and has two directions:

1. Undo the completed steps, mark the migration as rolled back (`prisma migrate resolve --rolled-back`), fix the script, and deploy again.
2. Finish the remaining steps by hand, then mark it applied (`prisma migrate resolve --applied`), which adds the history row without running the SQL.

Flyway handles the same situation with `repair`. On databases with transactional DDL a failed migration rolls back on its own. Elsewhere, Flyway marks it as failed in the history table, and its FAQ prescribes four steps: undo the migration's changes by hand, run `flyway repair`, fix the script, and migrate again. Repair removes failed entries and realigns stored checksums with the files on disk, but leftover objects remain yours to clean up.

Both tools edit the ledger rather than the schema. That is the general shape of recovery in every runner: you move the recorded position to match reality, then let the loop continue. Rewinding the position is only safe if the steps you will re-run are idempotent.

### Transactions help less than you expect

PostgreSQL runs most DDL inside transactions, so a whole migration can roll back cleanly. Some operations refuse: `CREATE INDEX CONCURRENTLY` cannot run in a transaction block, and if it fails it leaves an `INVALID` index that still costs write overhead until you drop it. MySQL commits implicitly on most DDL, so a multi-statement migration there can always half-apply. Write migrations as if they might stop at any line: `IF NOT EXISTS`, `IF EXISTS`, and one risky operation per file.

### Long backfills do not belong in the deploy path

A migration runner applies steps synchronously, usually while a deploy waits. An `UPDATE` over fifty million rows holds locks, bloats the write-ahead log and can time out the deploy halfway. Large backfills should run in batches, each one its own short transaction, with a predicate that makes reruns harmless:

```sql
UPDATE contact SET phones = ARRAY[phone]
WHERE id IN (
  SELECT id FROM contact
  WHERE phones IS NULL AND phone IS NOT NULL
  LIMIT 5000
);
-- repeat until it updates 0 rows
```

The `phones IS NULL` filter is the progress marker: the job can crash, restart or run twice and converge on the same result.

### Old code keeps running during the deploy

Rolling deploys run old and new application versions against one database at the same time. A migration that renames or drops a column breaks the old version the moment it applies. The fix is expand and contract, known as parallel change:

![Expand and contract in three releases: first add the phones column while old code still works, then backfill in batches while code writes both columns, then drop the phone column once only new code runs](./diagrams/expand-contract.png)

Turning a single `phone` value into a list is a typical case. The expand migration adds `phones` as nullable. The next release writes both columns and reads `phones` first, falling back to `phone`, while the batched backfill copies the old value into position one of the list. Only after every reader uses `phones` does a contract migration drop `phone`. Martin Fowler's write-up warns that skipping the contract step can leave you "in a worse state than you started". In practice that means two columns holding the same fact, and no code that clearly owns either one.

## When to use it, and when not to

Use versioned migrations for any database that has more than one long-lived copy or holds data you cannot regenerate. That covers nearly every server database and every on-device store that survives app updates.

They fit less well in a few places. Throwaway development databases are faster to reset than to migrate. Very large data reshaping is better run as a resumable background job, with the migration only adding the columns it needs. Down or undo migrations are rarely trustworthy for data changes, because a dropped column's contents cannot be recreated; plan to roll forward with a new migration instead.

Check your own case against this list:

- The database has copies you cannot recreate from scratch: use versioned migrations.
- The application breaks if certain rows are missing: ship them as a migration with stable keys and `ON CONFLICT DO NOTHING`.
- A change touches more than a few hundred thousand rows: add the column in a migration, backfill in idempotent batches outside the deploy.
- Old and new code run at once: split renames and drops into expand, migrate and contract releases.
- The store lives on user devices: write an explicit migration for every version step and test upgrades from each old schema.
- A migration already ran anywhere: do not edit it; add the next one.

## Sources

- [Prisma: About migration histories](https://www.prisma.io/docs/orm/prisma-migrate/understanding-prisma-migrate/migration-histories)
- [Prisma: Patching and hotfixing](https://www.prisma.io/docs/orm/prisma-migrate/workflows/patching-and-hotfixing)
- [Prisma: Seeding](https://www.prisma.io/docs/orm/prisma-migrate/workflows/seeding)
- [Android Developers: Migrate your Room database](https://developer.android.com/training/data-storage/room/migrating-db-versions)
- [Flyway: Migrations](https://documentation.red-gate.com/fd/migrations-271585107.html)
- [Flyway: Schema history table](https://documentation.red-gate.com/fd/flyway-schema-history-table-273973417.html)
- [Flyway: Validate](https://documentation.red-gate.com/fd/validate-277578898.html)
- [Flyway: Repair](https://documentation.red-gate.com/fd/repair-277578892.html)
- [Flyway: Frequently asked questions](https://documentation.red-gate.com/flyway/reference/usage/frequently-asked-questions)
- [PostgreSQL: CREATE INDEX](https://www.postgresql.org/docs/current/sql-createindex.html)
- [MySQL: Statements that cause an implicit commit](https://dev.mysql.com/doc/refman/8.0/en/implicit-commit.html)
- [Martin Fowler: Parallel Change](https://martinfowler.com/bliki/ParallelChange.html)
