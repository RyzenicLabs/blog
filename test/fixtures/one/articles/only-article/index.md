---
title: "A valid fixture article"
description: "A fixture article whose description is long enough to satisfy the fifty character minimum."
date: 2026-12-13
author: akhila
topic: networking
tags: [tcp]
coverAlt: "A diagram of a flow"
---

Intro. A connection starts with a handshake, then carries data until one side closes it. This fixture
exercises the article page: headings, a diagram, code, a table and the sources list.

## How the handshake works

The client sends `SYN`, the server answers `SYN-ACK`, and the client finishes with `ACK`.

![Three boxes joined by arrows: client, network, server](./diagrams/flow.png)

### Sequence numbers

Each side picks an initial sequence number, and every byte it sends after that is counted from it.

```ts
export function nextSeq(isn: number, bytes: number): number {
  return (isn + bytes) % 2 ** 32;
}
```

## Closing the connection

Either side sends `FIN`. The other acknowledges it and, when it is done, sends its own.

```sh
ss -tan state time-wait | wc -l
```

> A socket in `TIME_WAIT` is not a leak. It is the protocol waiting out stray packets.

| State | Who | Why |
|---|---|---|
| FIN_WAIT_1 | closer | sent FIN |
| TIME_WAIT | closer | waits 2×MSL |

## Sources

- [RFC 9293: Transmission Control Protocol](https://www.rfc-editor.org/rfc/rfc9293)
- [Example](https://example.com)
