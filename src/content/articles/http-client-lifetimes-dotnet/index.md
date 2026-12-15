---
title: "HttpClient lifetimes in .NET: sockets, DNS and the handler underneath"
description: "Why new HttpClient per request exhausts ports, why one forever-client misses DNS changes, and how PooledConnectionLifetime and IHttpClientFactory each fix both."
date: 2026-12-16
author: akhila
topic: networking
tags: [dotnet, http, connection-pooling, dns]
coverAlt: "The .NET logo beside a power strip of connection plugs cabled to one globe; one socket is empty and a fresh plug is on its way in."
coverMotif: network
draft: false
---

`HttpClient` has a reputation for being easy to misuse, and the advice about it seems to contradict itself. "Don't create one per request" and "don't keep one forever" both sound right, and both are. The contradiction goes away once you stop thinking about the `HttpClient` object and look at what it wraps: a handler that owns a pool of TCP connections. Every lifetime rule in .NET's HTTP stack is really a rule about that pool.

## What an HttpClient actually holds

An `HttpClient` is a thin object: default headers, a base address, a timeout, and a reference to an `HttpMessageHandler`. In .NET Core 2.1 and later the handler at the bottom of that chain is `SocketsHttpHandler`, and the handler is what owns the connection pool. Each pool keeps open TCP (and usually TLS) connections to each server it talks to, so the next request to the same server can skip the TCP and TLS handshakes.

Two facts about that pool drive everything else:

1. **A new handler means a new, empty pool.** A request through a fresh handler always opens a new connection, even if another handler already has an idle one to the same server.
2. **DNS is resolved only when a connection is created.** The handler does not track DNS time-to-live values. As long as a pooled connection stays open, requests keep going to the address it was opened to.

The two classic bugs are each of these facts pushed to an extreme.

## Bug one: a new client per request

```csharp
// Made-up example. Don't do this on a hot path.
public async Task<Product?> GetProductAsync(string id)
{
    using var client = new HttpClient();          // new handler, new pool
    return await client.GetFromJsonAsync<Product>(
        $"https://catalog.example.com/products/{id}");
}                                                  // pool disposed, connection closed
```

Every call builds a handler, opens a new connection (DNS, TCP handshake, TLS handshake), sends one request and then closes the connection when the client is disposed. Apart from the wasted latency, closing has a cost that outlives the object. TCP requires the side that closes a connection first to stay in the TIME-WAIT state for twice the maximum segment lifetime. RFC 9293 takes the MSL to be two minutes, as an engineering choice (operating systems use their own, often shorter, values). So the port a closed connection used is not released the moment you dispose the client.

At a few requests per second nobody notices. Under load, closed sockets pile up in TIME-WAIT faster than they expire, the machine runs out of available ports, and new connections start to fail. The .NET guidance names this directly: reuse `HttpClient` instances for as many requests as possible, or you can exhaust the available ports.

## Bug two: one client forever

The obvious fix is a single static client:

```csharp
// Made-up example: fixes port exhaustion, introduces a quieter bug.
private static readonly HttpClient Catalog = new()
{
    BaseAddress = new Uri("https://catalog.example.com/"),
};
```

Now there is one pool, connections are reused, and the port problem is gone. But by default `SocketsHttpHandler.PooledConnectionLifetime` is infinite, so a busy connection can stay open for the life of the process. If `catalog.example.com` moves to a new address, say during a blue-green deployment or a regional failover, this client keeps sending requests to the old one until something breaks the connection. Idle connections do get closed (`PooledConnectionIdleTimeout` is one minute in .NET 6 and later), so the bug shows up mostly on services busy enough that their connections never go idle, which tend to be the ones where it matters most.

## Fix one: a long-lived client with a connection lifetime

The direct fix keeps the single client and puts a maximum age on each connection:

```csharp
private static readonly HttpClient Catalog = new(new SocketsHttpHandler
{
    PooledConnectionLifetime = TimeSpan.FromMinutes(2),
})
{
    BaseAddress = new Uri("https://catalog.example.com/"),
};
```

`PooledConnectionLifetime` counts from when the connection was opened, whether it has been busy or idle. Once a connection is older than that, the handler stops reusing it, and it is closed after its last request finishes. The next request opens a new connection, which means a fresh DNS lookup. You keep one pool and connection reuse, and DNS changes take effect within the interval you chose. Pick the interval for how quickly you need to follow DNS changes. Two minutes is an example, not a magic number.

This is Microsoft's recommendation for .NET Core and .NET 5+: a static or singleton client with `PooledConnectionLifetime` set solves both problems without any extra machinery. A handful of differently configured long-lived clients is also fine. What matters is that they aren't created per request.

## Fix two: short-lived clients from IHttpClientFactory

`IHttpClientFactory` takes the opposite approach: clients are short-lived, and the factory pools the expensive part.

![Two new CatalogClient instances share the factory's active handler and connection pool, which connects to the current DNS address 203.0.113.20. A third CatalogClient, held by a singleton for three minutes, still uses an expired handler and pool that connect to the old address 203.0.113.10.](./diagrams/client-handler-pool.png)

Every `CreateClient` call, and every injected typed client, gets a new `HttpClient` object, but the handler underneath comes from a cache: one active handler per client name. The factory retires a handler after its `HandlerLifetime`, two minutes by default, and the next client gets a new handler with a new pool (and so new connections and fresh DNS). Retired handlers are disposed only once no client uses them any more. Disposing a factory-made client doesn't dispose its handler, so the per-request `using` pattern that caused port exhaustion is harmless here.

```csharp
// Made-up example: a typed client registered with the factory.
builder.Services.AddHttpClient<CatalogClient>(client =>
{
    client.BaseAddress = new Uri("https://catalog.example.com/");
});

public sealed class CatalogClient(HttpClient http)
{
    public Task<Product?> GetAsync(string id) =>
        http.GetFromJsonAsync<Product>($"products/{id}");
}
```

The factory also gives you named configurations, logging and a place to plug in delegating handlers for retries or auth, which is often the real reason to use it.

## The trap: a short-lived client kept long

The diagram's third client is the failure mode to watch for. Typed clients are registered as transient, and they are meant to be as short-lived as the `HttpClient` inside them. Inject `CatalogClient` into a singleton and the singleton holds that one instance for the life of the process. The factory has no control over a client once it has handed it out, so the handler never rotates. You are back to bug two, with the handler rotation you thought you had silently turned off.

The .NET documentation gives two ways out. Inject `IHttpClientFactory` into the singleton and call `CreateClient` when you need a client, or keep the typed client and give it a `SocketsHttpHandler` with `PooledConnectionLifetime`, so connections rotate even though the handler doesn't:

```csharp
builder.Services.AddHttpClient<CatalogClient>(client =>
    {
        client.BaseAddress = new Uri("https://catalog.example.com/");
    })
    // .NET 5+; on older packages use ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { ... })
    .UseSocketsHttpHandler((handler, _) =>
        handler.PooledConnectionLifetime = TimeSpan.FromMinutes(2))
    .SetHandlerLifetime(Timeout.InfiniteTimeSpan); // the handler rotates connections itself
```

With the connection lifetime on the handler, factory-level rotation is redundant, which is why this pattern turns it off.

## Other trade-offs

**Cookies.** Because the factory shares handlers between clients, it also shares their `CookieContainer`. Cookies can leak between unrelated callers, and they vanish when the handler is recycled. Microsoft recommends avoiding `IHttpClientFactory` when your app needs cookies. Separate long-lived clients are the documented way to keep cookie containers apart.

**Too many names.** Each client name gets its own handler and pool. Deriving client names from unbounded input, such as one name per tenant, creates unbounded pools and the resource exhaustion that comes with them.

**Scoped services in handlers.** The factory creates a separate dependency-injection scope for each handler, and that scope lives as long as the handler, not the incoming request. Don't cache per-request data, like the current user, inside a delegating handler.

**IP endpoints.** If you call a fixed IP address rather than a host name, DNS can't change underneath you, and an infinite connection lifetime is fine.

## When to use which

- **A library or a background worker with a few upstreams:** a long-lived `HttpClient` per upstream with `PooledConnectionLifetime` set. No container needed, and easy to reason about.
- **An app that already uses dependency injection and wants named configurations, logging and resilience handlers:** `IHttpClientFactory` with typed clients, kept out of singletons, or with `UseSocketsHttpHandler` and a connection lifetime when they must live in one (.NET 5+; on older packages use `ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { ... })`).
- **Anything that creates and disposes `HttpClient` with its own handler per call:** change it. That is the one pattern that is wrong everywhere.
- **.NET Framework:** `SocketsHttpHandler` doesn't exist there, so use `IHttpClientFactory`.

## Sources

- [HttpClient guidelines for .NET](https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/http/httpclient-guidelines)
- [Use IHttpClientFactory (.NET)](https://learn.microsoft.com/en-us/dotnet/core/extensions/httpclient-factory)
- [SocketsHttpHandler.PooledConnectionLifetime](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.socketshttphandler.pooledconnectionlifetime)
- [SocketsHttpHandler.PooledConnectionIdleTimeout](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.socketshttphandler.pooledconnectionidletimeout)
- [RFC 9293: Transmission Control Protocol, TIME-WAIT and MSL](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.4.2)
