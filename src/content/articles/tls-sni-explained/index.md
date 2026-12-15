---
title: "TLS SNI explained: how one IP address serves many HTTPS sites"
description: "How the TLS server_name extension lets a server pick the right certificate before any HTTP is sent, what it leaks to the network, and the bugs it causes."
date: 2026-12-16
author: akhila
topic: networking
tags: [tls, https, sni, ech]
coverAlt: "Two cartoony servers shaking hands, one holding up a name tag that reads shop.example.com, with a key badge in the corner."
coverMotif: handshake
draft: false
---

An HTTP/1.1 client must send the site's name in every request: the `Host` header is how one web server on one address serves many sites. HTTPS breaks that, because the TLS handshake happens before a single byte of HTTP is sent. The server has to present a certificate, which says which site it is, before it has seen the `Host` header that would tell it which site the client wants.

Server Name Indication (SNI) solves this by putting the host name into the TLS handshake itself. It is one small extension, but it shapes how load balancers route traffic, what a network observer can see, and a family of "works with the hostname, breaks with the IP" bugs.

## The chicken-and-egg problem

Picture one server at `198.51.100.7` hosting `shop.example.com` and `blog.example.com`, each with its own certificate. A client connects to port 443 and sends a TLS ClientHello. Without more information, the server has two options: always send the same certificate, which fails validation for every other site, or give every HTTPS site its own IP address. For years the practical answers were exactly those: one address per site, or certificates that list many names.

RFC 6066 describes the gap plainly. TLS had no way for a client to tell a server which name it was contacting, and that made it hard to run several "virtual" servers behind one network address.

## How the extension works

SNI is the `server_name` extension in the ClientHello. Its body is a list of names, each tagged with a type. Only one type is defined, `host_name`, and the list may not hold more than one name of the same type, so in practice a client sends exactly one host name. The rules for that name are strict:

- it is the DNS host name in ASCII, with no trailing dot;
- internationalised names are sent in their ASCII "A-label" form;
- literal IPv4 and IPv6 addresses are not allowed.

![A client opening https://shop.example.com sends a ClientHello with server_name shop.example.com to one server at 198.51.100.7:443. The server reads server_name and picks the certificate for shop.example.com. A server_name of blog.example.com selects the blog.example.com certificate. No SNI or an unknown name gets a default certificate or an unrecognized_name alert.](./diagrams/one-ip-many-names.png)

The server reads the name before choosing anything. RFC 6066 says a server *may* use it to pick a certificate, and if it does, it confirms by returning an empty `server_name` extension (in TLS 1.3, inside the encrypted EncryptedExtensions message). If it doesn't recognise the name, it can either abort the handshake with a fatal `unrecognized_name` alert or carry on, typically with its default certificate. The RFC discourages sending the alert as a mere warning, because clients react unpredictably to it.

TLS 1.3 tightened this up. RFC 8446 requires every implementation to support `server_name` for applications that can use it, says clients *should* send it when applicable, and lets servers *require* it: a server that requires SNI should answer a ClientHello without one with a `missing_extension` alert. In other words, a modern client that connects without SNI may simply be refused.

## What the network can see

SNI travels in the ClientHello, and the ClientHello is not encrypted. It can't be: the client and server haven't agreed on any keys yet.

![TLS 1.3 handshake. The ClientHello (server_name, ALPN, key share) and ServerHello (key share) are sent in the clear. EncryptedExtensions, Certificate, CertificateVerify and both Finished messages are encrypted with handshake keys, then the HTTP request follows as application data. An on-path observer sees IP addresses, ports and server_name, but not the certificate, URL path or headers.](./diagrams/handshake-visibility.png)

TLS 1.3 encrypts every handshake message after the ServerHello, including the certificate, which TLS 1.2 still sent unencrypted. That makes the SNI value the most explicit remaining signal about which site you are visiting. The ECH specification calls plaintext SNI perhaps the most sensitive information left unencrypted in TLS 1.3. Even if DNS lookups are encrypted and many sites share an address, the name is right there in the first packet.

**Encrypted Client Hello (ECH)**, standardised in RFC 9849 in 2026, closes that gap. The client builds two ClientHellos. The *inner* one carries the real name and other sensitive extensions, and it is encrypted under a public key the server published. The *outer* one is what goes on the wire: it carries the encrypted inner hello and, in its own `server_name`, the public name of the provider's client-facing server rather than the real site. The client typically gets the key and that public name from DNS, from DNS, in the `ech` parameter of an HTTPS record (RFC 9460), as specified in RFC 9848. An observer then learns that you reached the provider, but not which of the servers behind it (the RFC calls them the anonymity set) you are talking to. ECH is not enough on its own: the RFC notes that plaintext DNS queries and the server's IP address can still give the site away, so it works best with encrypted DNS and many sites behind one provider.

## SNI as a routing key

Because the name is readable without decrypting anything, infrastructure uses it to route. A TLS passthrough proxy reads the ClientHello, picks a backend by `server_name`, and forwards the still-encrypted stream, so the backend terminates TLS and holds the private key. nginx's `ssl_preread` module does this:

```nginx
# Made-up example: route by SNI without terminating TLS.
stream {
    map $ssl_preread_server_name $backend {
        shop.example.com  shop_pool;
        blog.example.com  blog_pool;
        default           shop_pool;
    }
    upstream shop_pool { server 192.0.2.11:443; }
    upstream blog_pool { server 192.0.2.21:443; }

    server {
        listen 443;
        ssl_preread on;
        proxy_pass $backend;
    }
}
```

This is also where SNI and HTTP can disagree. The proxy routed on the TLS name, but the backend serves whatever the HTTP `Host` (or HTTP/2 `:authority`) asks for. HTTP/2 makes the mismatch routine: RFC 9113 lets a client reuse one connection for several host names, as long as the certificate is valid for all of them. If a middlebox picked the backend by SNI, requests for the second name land on the backend chosen for the first. The standard answer is status `421 Misdirected Request`: a server that is not authoritative for a request on this connection returns 421, and the client may retry on a fresh connection.

## Failure modes

**Connecting by IP address.** IP literals aren't allowed in SNI, so a client given `https://198.51.100.7/` usually sends no `server_name` at all. The server falls back to its default certificate or refuses the handshake. Health checks, scripts and service meshes that dial addresses directly hit this first. The symptom is a certificate name mismatch that never happens in a browser.

**Testing a backend directly.** To test one server under its real name, keep the name and change only the address. `curl --connect-to` sends the connection elsewhere but leaves SNI, certificate checks and the `Host` header on the original name:

```sh
curl --connect-to shop.example.com:443:198.51.100.7:443 https://shop.example.com/health
```

**Seeing what the server does without SNI.** `openssl s_client` sends the `-connect` name as SNI when it looks like a DNS name, `-servername` sets it explicitly, and `-noservername` leaves it out:

```sh
openssl s_client -connect 198.51.100.7:443 -servername shop.example.com </dev/null
openssl s_client -connect 198.51.100.7:443 -noservername </dev/null
```

If the second command shows a different certificate or fails, any client that can't send SNI will see the same thing.

**Session resumption across names.** A resumed session is tied to the name it was created for. RFC 6066 forbids a server from resuming when the new `server_name` differs, and in TLS 1.3 a client may only resume if the new name is valid for the original certificate. Clients that pool sessions across host names get a full handshake instead of an error. That costs latency, not correctness.

**A different name in SNI and Host.** Sending one name in the handshake and another in HTTP is usually a bug in a client or proxy. Expect 421 responses, wrong backends or rejected requests, depending on the server.

## When it matters to you

You rarely configure SNI on the client side: HTTP libraries send the URL's host name automatically. It matters when you:

- run several HTTPS names on shared addresses, where certificate selection depends on it;
- build or operate proxies and load balancers that route on it;
- call services by IP, through custom resolvers or across connection pools, where the name in the handshake may not be the one you think;
- care about what your traffic reveals, where SNI is the leak and ECH is the fix.

When a TLS error makes no sense, check which name went into the ClientHello first. It is usually the one thing that differs between the call that works and the call that doesn't.

## Sources

- [RFC 6066, Section 3: Server Name Indication](https://www.rfc-editor.org/rfc/rfc6066.html#section-3)
- [RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3](https://www.rfc-editor.org/rfc/rfc8446.html)
- [RFC 9849: TLS Encrypted Client Hello](https://www.rfc-editor.org/rfc/rfc9849.html)
- [RFC 9848: Bootstrapping TLS Encrypted ClientHello with DNS Service Bindings](https://www.rfc-editor.org/rfc/rfc9848.html)
- [RFC 9113, Section 9.1.1: HTTP/2 connection reuse](https://www.rfc-editor.org/rfc/rfc9113.html#section-9.1.1)
- [RFC 9110, Section 15.5.20: 421 Misdirected Request](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.20)
- [nginx ngx_stream_ssl_preread_module](https://nginx.org/en/docs/stream/ngx_stream_ssl_preread_module.html)
- [OpenSSL s_client manual](https://docs.openssl.org/3.5/man1/openssl-s_client/)
- [curl manual: --connect-to](https://curl.se/docs/manpage.html#--connect-to)
