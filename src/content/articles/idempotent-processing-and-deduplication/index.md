---
title: "Idempotent processing: make redeliveries and repeated triggers harmless"
description: "At-least-once delivery means every handler sees duplicates. A unique key claimed in the same transaction as the effect turns the second copy into a no-op."
tags:
  - "distributed-systems"
  - "idempotency"
  - "databases"
  - "messaging"
coverAlt: "Two identical envelopes reach a gate with a key. One passes through to a green check mark and the duplicate is turned aside."
coverMotif: "flow"
author: akhila
aiDrafted: true
draft: false
topic: distributed-systems
date: 2026-12-25
---

Any system that retries will deliver some work twice: a queue redelivers after a missed ack, a scheduler fires again after a restart, a rescan walks over items it already saw. You can't stop the duplicates, but you can make the second copy do nothing: **claim a unique key for each item in the same transaction as its effect**, and let the database's unique constraint, not your code, decide which copy wins.

## Duplicates are the price of never losing a message

At-least-once delivery is the default because the alternative loses data. A consumer that processes an event and crashes before acknowledging it can't tell the broker what happened, so the broker sends it again. The same goes for an HTTP request that times out: the server may have done the work, and only a retry can find out. So the sender can't promise a message arrives exactly once. What you can get is an effect that happens once, and that is the handler's job.

Some operations are idempotent by nature, such as setting a status to `shipped` or a `PUT` that overwrites a document. The trouble comes from effects that accumulate: inserting a row, sending an email, charging a card. These need a record that says "this item is already handled", keyed by something stable: the event ID, the source record's ID, or a key the client generated before its first attempt.

## The unique constraint does the deciding

The obvious version is check-then-act: look up the event ID, and if it's missing, process the event and insert the marker. Two workers that get the same redelivery can both run the lookup before either one inserts, both see nothing, and both process the event. Wrapping this in a transaction doesn't help under the default isolation level of most databases, such as PostgreSQL's read committed, because reading a missing row doesn't stop another transaction from inserting it.

The race goes away when the marker insert is itself the check. Put a primary key or unique index on the item key and insert with a conflict clause: SQLite's `INSERT OR IGNORE`, PostgreSQL's `ON CONFLICT DO NOTHING`, or Room's `OnConflictStrategy.IGNORE`. Exactly one insert succeeds, and the database tells every other one that it lost.

![Flow of one delivery: the handler inserts the event key with conflicts ignored; a new row leads to applying the effect and committing, a conflict leads to acknowledging and skipping](./diagrams/claim-flow.png)

### One transaction per delivery

The handler runs the same steps for every delivery:

1. Open a transaction.
2. Insert the marker row for the item key, ignoring conflicts.
3. If no row was inserted, this is a duplicate: commit and acknowledge.
4. Otherwise apply the effect in the same transaction, commit, then acknowledge.

In Room, an ignored insert reports the conflict by returning -1 as the row ID:

```kotlin
@Entity(tableName = "processed_event")
data class ProcessedEvent(@PrimaryKey val eventId: String, val receivedAt: Long)

@Dao
interface ProcessedEventDao {
    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun claim(event: ProcessedEvent): Long // -1 when the key already exists
}

suspend fun handle(db: ShopDatabase, event: OrderPlaced) = db.withTransaction {
    val rowId = db.processedEventDao().claim(ProcessedEvent(event.id, System.currentTimeMillis()))
    if (rowId != -1L) {
        db.orderDao().insert(Order(id = event.orderId, totalCents = event.totalCents))
    }
}
```

The marker and the order row commit together. If the process crashes before the commit, neither row exists and the redelivery starts clean. If it crashes after the commit but before the ack, both rows exist and the redelivery hits the conflict.

`REPLACE` can't stand in for `IGNORE`. SQLite's REPLACE deletes the existing row and inserts a new one, so a duplicate quietly overwrites the original marker, and Room's insert never returns -1. You lose exactly the signal you needed.

## Where it breaks: effects outside the transaction

### The crash window around an external call

The guarantee covers only effects inside the same database transaction. A card charge or an email happens somewhere else, which leaves a window. Mark first and crash before the call, and the item is marked but never handled. Call first and crash before the mark, and the redelivery makes the call again.

The usual fix is to give the marker states and pass the item key downstream as an idempotency key. Claim the row as `pending`, call the external API with the key, and set the row to `done` when the call returns. A retry of a `pending` item repeats the call with the same key, and the remote side returns the first result instead of acting twice.

For API v1, Stripe saves the status code and body of the first request made with a key, returns that saved response on retries, and returns an error if the key comes back with different parameters. The saved response can be a `500`, so a `pending` row whose replay keeps failing needs a new key or a person to look at it.

![Sequence: the worker claims the item as pending in the database, calls the payment API with the item's key, times out, retries with the same key, gets the cached result back, and marks the row done](./diagrams/external-key.png)

If the downstream service doesn't accept idempotency keys, nothing you do locally closes the window. You have to pick at-most-once (mark first and accept a rare lost action) or at-least-once (act first and accept a rare repeat). Either way, alert on `pending` rows that stay stale.

### Keys that expire or drift

Deduplication only works for as long as the key is stored, and only if the key stays the same. Stripe removes v1 keys once they are at least 24 hours old, and a retry after that counts as a new request. Locally, if you prune the marker table after a week, a redelivery older than a week gets processed again. A key built from a timestamp, or a fresh UUID for each attempt, catches no duplicates at all. The key has to be fixed before the first attempt.

## When to use it, and when not to

Use a processed-marker table whenever the transport can repeat itself and the effect adds something new. Skip it when the effect already overwrites a value. Also skip the extra table when the target table has its own natural unique key: the conflict clause on that table already acts as the marker, and a second table only adds writes.

- Does your queue, scheduler or client retry? Then duplicates will arrive.
- Does the effect add something (a row, a message, a charge) rather than set a value?
- Can the marker and the effect commit in one transaction? If not, does the downstream service accept an idempotency key?
- Does the key stay the same across retries, and is it kept longer than the longest possible redelivery delay?
- Does the insert use `IGNORE` or `DO NOTHING`, and not `REPLACE`?

## Sources

- [Stripe API reference: Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- [Android Developers: OnConflictStrategy (Room)](https://developer.android.com/reference/androidx/room/OnConflictStrategy)
- [SQLite: The ON CONFLICT clause](https://www.sqlite.org/lang_conflict.html)
- [PostgreSQL documentation: INSERT](https://www.postgresql.org/docs/current/sql-insert.html)
