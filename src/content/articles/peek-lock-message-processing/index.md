---
title: "Peek-lock message processing: what the lock really promises"
description: "How peek-lock receive works in a message broker, why it gives at-least-once delivery, and how lock expiry, renewal and dead-lettering shape a reliable consumer."
date: 2026-12-16
author: akhila
topic: distributed-systems
tags: [messaging, azure-service-bus, idempotency, queues]
coverAlt: "A queue of envelopes on a conveyor, one held under a padlock while a stopwatch counts down; a tag reads 'lock 60s', with an Azure badge in the corner."
coverMotif: queue
draft: false
---

A queue consumer has one hard question to answer for every message: when is it safe for the broker to forget this message? Answer too early and a crash loses work. Answer too late and the work runs twice. Peek-lock (or a close cousin such as SQS's visibility timeout) is the answer many queue brokers give, and it is worth understanding exactly, because almost every "we processed that order twice" incident comes back to a misunderstanding of what the lock promises.

This article uses Azure Service Bus as the running example because its documentation spells the mechanism out precisely. Amazon SQS's visibility timeout is the same idea under another name, and the same reasoning applies to it.

## Two ways to take a message

Service Bus offers two receive modes. In **receive-and-delete**, the broker considers a message settled the moment it sends it. The message is gone from the queue as soon as it is on the wire, so if the transfer fails or the consumer crashes halfway through, that message is lost. That is at-most-once delivery. It is cheap and fast, and fine for data that is worthless a few seconds later, such as telemetry samples.

In **peek-lock**, the broker hands the message to one receiver and holds an exclusive lock on it, so competing receivers on the same queue skip it and take the next unlocked message. The message stays in the queue. The receiver must then *settle* it explicitly:

- **Complete** tells the broker the work succeeded, and the broker deletes the message.
- **Abandon** releases the lock at once, so the message can be delivered again.
- **Dead-letter** moves the message to the queue's dead-letter subqueue, for messages that will never succeed however often they are retried.
- **Defer** sets the message aside so it can be fetched later by its sequence number.

If the receiver does none of these, the lock simply runs out and the message goes back to the front of the retrieval order.

![Sequence: a producer sends order 42 to orders-queue. Worker A receives it with a lock and DeliveryCount 1. On success it starts handling the order, renews the lock while the handler is still running, finishes handling and completes, and the queue deletes the message. If worker A crashes instead, the lock expires, and worker B receives the same message with a new lock and DeliveryCount 2.](./diagrams/peek-lock-sequence.png)

## The lock is a lease, not a guarantee

The lock has a duration, set on the queue or subscription. In Service Bus the default is one minute and the maximum is five. A receiver that needs longer must renew the lock before it runs out, either by calling the renew operation itself or by letting the client library do it: the .NET `ServiceBusProcessor` renews automatically for up to `MaxAutoLockRenewalDuration`, which defaults to five minutes.

Think of the lock as a lease with a timer, owned by a connection. Service Bus documents that a lock can be lost before its timer runs out, for example during a service update, when entity properties change, or when the client's connection drops. A lost lock surfaces as an error, `ServiceBusException` with reason `MessageLockLost` in the .NET SDK (the equivalent in other SDKs), and the message becomes available to other receivers. Unlike an expired lock, a lost lock does not increment the delivery count.

This is the important consequence: **a consumer can still be working on a message that the broker has already handed to someone else.** Nothing stops worker A's code from running after its lock is gone. The broker only stops worker A from *completing* the message, because completion needs a valid lock. By then worker B may have started on the same order.

![Timeline: at 0 s worker A receives the message with a lock until 60 s. At 45 s it renews to 105 s. At 70 s it crashes while the lock is still held. At 105 s the lock expires and the message is visible again. Worker B receives it with DeliveryCount 2. A message that fails every time ends in the dead-letter queue once DeliveryCount passes the limit, 10 by default.](./diagrams/lock-timeline.png)

The timeline also shows the cost of a long lock. When worker A dies at 70 seconds, nobody works on the message until 105 seconds. The Service Bus guidance says it directly: set the lock a little above your normal processing time, because when a client stops working, the message becomes available again only after the lock duration passes.

## Delivery count and the dead-letter queue

Every time a message is delivered under peek-lock and then either abandoned or left to expire, the broker increments its delivery count. When the count exceeds the queue's maximum delivery count (10 by default in Service Bus), the broker moves the message to the dead-letter queue with the reason `MaxDeliveryCountExceeded`. This cannot be turned off, only raised.

This is what keeps a "poison" message, one that crashes the handler every time, from cycling forever. It also means a slow but healthy handler can dead-letter good messages: if processing regularly outlives the lock, each attempt counts as a failed delivery. Dead-lettered messages are not cleaned up automatically. Someone has to watch that queue, inspect the messages and resubmit or discard them.

## At-least-once means "write idempotent handlers"

Put the pieces together and peek-lock gives at-least-once delivery. A message is removed only after a successful complete, so it is never silently lost, but it can be processed more than once:

- the handler finishes, but the complete call fails because the network dropped or the lock was already gone;
- the lock expires during slow processing and a second worker picks the message up;
- the process crashes after writing to the database but before completing.

The broker cannot fix this for you. The handler has to be idempotent: running it twice must have the same effect as running it once. The Service Bus documentation suggests the standard tool, a sender-assigned `message-id` that identifies the business operation, so the receiver can recognise a repeat. A common shape is to record the message id in the same database transaction as the work, behind a unique constraint:

```csharp
// Made-up example: an order handler that is safe to run twice.
var processor = client.CreateProcessor("orders-queue", new ServiceBusProcessorOptions
{
    AutoCompleteMessages = false,                         // settle explicitly
    MaxAutoLockRenewalDuration = TimeSpan.FromMinutes(10), // renew while we work
    MaxConcurrentCalls = 4,
});

processor.ProcessMessageAsync += async args =>
{
    var order = args.Message.Body.ToObjectFromJson<OrderPlaced>();

    if (order.Total < 0)
    {
        // Retrying will never fix a malformed message.
        await args.DeadLetterMessageAsync(args.Message,
            deadLetterReason: "InvalidOrder",
            deadLetterErrorDescription: "Total is negative");
        return;
    }

    await using var tx = await db.BeginTransactionAsync(args.CancellationToken);
    bool firstTime = await db.TryInsertProcessedAsync(args.Message.MessageId, tx);
    if (firstTime)
        await db.ReserveStockAsync(order, tx);
    await tx.CommitAsync(args.CancellationToken);

    await args.CompleteMessageAsync(args.Message); // a repeat just completes again
};

processor.ProcessErrorAsync += args =>
{
    logger.LogError(args.Exception, "Receive failed on {Entity}", args.EntityPath);
    return Task.CompletedTask;
};

// Nothing is received until the processor is started.
await processor.StartProcessingAsync();
```

Two details matter here. The dedupe record and the effect commit together, so there is no window where one exists without the other. And `AutoCompleteMessages` is off, so the code decides when to complete. With the default (`true`), the processor completes the message when the handler returns. If the handler throws without settling, the processor abandons the message whichever way that option is set.

Side effects outside your database, such as calling a payment API or sending an email, need the same treatment on the other side: an idempotency key that the downstream service honours.

## Failure modes worth designing for

**Prefetch plus a short lock.** Prefetching pulls messages into a local buffer ahead of your calls. In peek-lock mode those messages are locked *when they are prefetched*, not when your code receives them, so a large buffer with slow processing hands your handler messages whose locks are nearly or already expired. The completes then fail and delivery counts climb. Service Bus advises sizing the lock to cover the processing time of the whole buffer plus one message, or using prefetch sparingly when processing is slow.

**Settling after the receiver closes.** The lock is tied to the receiver and its connection. Close the receiver before settling and the settlement never reaches the broker: the message stays locked until the timer runs out, then comes back with a higher delivery count. Repeat that and good messages end up dead-lettered with `MaxDeliveryCountExceeded`.

**Renewal that hides a hang.** Automatic renewal keeps the lock alive as long as the process is alive, including when the handler is stuck on a call that never returns. Give the handler its own timeout, for example a `CancellationTokenSource` linked to `args.CancellationToken` (which only fires when the processor stops) with `CancelAfter`, so a hung call fails and the message is abandoned instead of renewed until the renewal limit.

**Retrying settlement on a lost lock.** When complete fails because the lock is gone, the message will be redelivered anyway. Retrying the complete on the old message cannot succeed. The fix is the idempotent handler, which turns the redelivery into a cheap no-op.

## When to use which mode

Use **peek-lock** whenever losing a message costs more than processing it twice, which covers most business events: orders, payments, provisioning jobs. Pair it with idempotent handlers, a lock duration a little above your typical processing time, and an alert on dead-letter queue depth.

Use **receive-and-delete** when a lost message is acceptable and throughput matters more: metrics, presence updates, cache invalidation hints that will be superseded soon anyway.

If your work regularly takes longer than the maximum lock, don't stretch the lock. Split the work: complete the message after recording a durable job, and let a separate process run the long part with its own progress tracking.

## Sources

- [Message transfers, locks, and settlement (Azure Service Bus)](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-transfers-locks-settlement)
- [Service Bus dead-letter queues](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues)
- [Prefetch Azure Service Bus messages](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-prefetch)
- [ServiceBusProcessorOptions.MaxAutoLockRenewalDuration](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebusprocessoroptions.maxautolockrenewalduration)
- [ServiceBusProcessorOptions.AutoCompleteMessages](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebusprocessoroptions.autocompletemessages)
- [Amazon SQS visibility timeout](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html)
