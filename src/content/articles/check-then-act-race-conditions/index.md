---
title: "Check-then-act races: when a validated state changes before the write"
description: "Why reading a row, checking it, then writing it is a race, and how conditional updates, version columns, row locks, constraints and SERIALIZABLE close the gap."
tags:
  - "databases"
  - "concurrency"
  - "postgresql"
  - "transactions"
coverAlt: "An invoice page with a padlock on it, between a status check and an UPDATE, with a stopwatch marking the gap between the two."
coverMotif: "flow"
author: akhila
aiDrafted: true
draft: false
topic: databases
date: 2026-12-23
---

If your code reads a row, decides the change is allowed, and then writes, another request can change that row between the read and the write. The check was true when you made it and false when you wrote. The fix is never "check more carefully". You have to move the check into the write, or make the database hold the state still until the write lands.

## A check that passed can be false by the time you write

**A check-then-act sequence is only safe if nothing can change the checked state before the act.** In a web app, two requests run on two connections, and a plain `SELECT` takes no locks. The MySQL manual says it directly: if you query data and then insert or update related data, "the regular SELECT statement does not give enough protection. Other transactions can update or delete the same rows you just queried."

Take an `invoices` table where a draft can be edited and a finalized invoice must not change. The handler looks harmless:

```python
row = db.fetchone("SELECT status FROM invoices WHERE id = %s", [inv_id])
if row.status != "draft":
    raise Conflict("invoice is finalized")
db.execute("UPDATE invoices SET amount = %s WHERE id = %s", [amount, inv_id])
```

Wrapping this in a transaction does not help at the default isolation level in PostgreSQL or MySQL. The `SELECT` reads a snapshot and locks nothing. The finalize request commits in the gap, and the edit's `UPDATE` matches by `id` alone, so it succeeds.

![Sequence: the edit request reads status draft, the finalize request commits status final, then the edit request updates the amount of an already finalized invoice](./diagrams/race.png)

The same shape appears in many forms: "is the username free, then insert", "is stock above zero, then decrement", "is the coupon unused, then redeem", and the stale browser form that shows a draft opened ten minutes ago. Every one of them has a window, and under load the window gets hit.

## Make the write itself carry the check

Every working fix does one thing: the database itself makes sure the condition still holds when the write takes effect, either by locking or by detecting the conflict and aborting. There are five common ways to arrange that, and the right one depends on what the check reads.

![Five mappings from what the check reads to a guard: same row to a WHERE condition, stale form to a version column, logic in code to a FOR UPDATE row lock, a row that must not exist to a unique index, and rules spanning other rows to SERIALIZABLE with retry](./diagrams/guards.png)

### Put the condition in the WHERE clause

When the check and the write touch the same row, put the check in the `UPDATE` and count the affected rows:

```sql
UPDATE invoices
SET amount = 950
WHERE id = 42 AND status = 'draft';
-- 0 rows affected: the invoice is gone or no longer a draft
```

This is safe because of how the update finds its target. In PostgreSQL's Read Committed mode, if another transaction has already changed the row, the updater waits for it to commit or roll back. If it committed, "the search condition of the command (the WHERE clause) is re-evaluated to see if the updated version of the row still matches." A row that was finalized in the meantime no longer matches, and the update affects zero rows. The application turns zero rows into a conflict response.

### The other four guards

When the check reads something other than the row being written, one of these takes the place of the `WHERE` condition:

- Version column: for stale forms, send an integer `version` with the form, require it on save (`AND version = 7`) and increment it on every write.
- `SELECT ... FOR UPDATE`: when the decision lives in application code, lock the row first; other writers to it wait until the transaction ends.
- Unique index with `ON CONFLICT`: when the rule is "this must not exist yet", the index is the real check, and `ON CONFLICT DO NOTHING` returns no row when the value is taken.
- Serializable with retry: when the rule spans rows the write does not touch, PostgreSQL fails one transaction with SQLSTATE `40001` if the combined result matches no serial order, and the caller retries the whole transaction.

## Where the guard quietly stops guarding

The two failures you are most likely to meet are a result nobody reads and a re-check that is narrower than it looks.

### A row count that nobody checks

A conditional update is only a guard if someone reads the affected-row count. ORMs often swallow it, and a `save()` that silently matched zero rows looks like success. MySQL reports changed rows by default, so an update that sets the values a row already has reports 0, unless the client connects with the `CLIENT_FOUND_ROWS` flag to get matched rows instead. Check which one your driver uses before treating 0 as a conflict.

### Re-evaluation only looks at rows already found

Read Committed re-checks the `WHERE` clause only against the new version of rows the statement already found. It does not search again for rows that newly match. The PostgreSQL docs show a `DELETE ... WHERE hits = 10` that removes nothing even though such a row exists before and after a concurrent update. Single-row guards keyed by primary key are fine. Guards that depend on *which* rows match are not, and those need Serializable or an explicit lock on a parent row.

## When to use it, and when not to

Guard every check whose failure would let a request change state that was meant to be fixed. Start with the cheapest guard that covers what the check reads; for most single-row state machines that is the `WHERE` condition, at no extra cost.

Some cases need no guard. If the check is advisory, such as a UI hint that a name looks taken, and the database enforces the rule anyway, the race costs only a less friendly error. If concurrent writers produce the same correct result, the window does no harm.

- Two requests can reach the same row at once (double clicks, retries, background workers): guard it.
- The check protects money, stock, or a record that must stay locked: guard it.
- The check is a hint and a constraint enforces the rule anyway: skip it.
- Concurrent writes of the same value lead to the same result: skip it.

## Sources

- [PostgreSQL documentation: Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [PostgreSQL documentation: Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html)
- [PostgreSQL documentation: INSERT (ON CONFLICT)](https://www.postgresql.org/docs/current/sql-insert.html)
- [MySQL 8.0 Reference Manual: Locking Reads](https://dev.mysql.com/doc/refman/8.0/en/innodb-locking-reads.html)
- [MySQL 8.0 C API: mysql_affected_rows()](https://dev.mysql.com/doc/c-api/8.0/en/mysql-affected-rows.html)
