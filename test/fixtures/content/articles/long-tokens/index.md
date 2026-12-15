---
title: "Why AbstractSingletonProxyFactoryBeanConfigurationResolverRegistry wraps at 320px"
description: "A fixture with long titles, long unbroken tokens and a very long shell line, for the narrow-screen checks."
date: 2026-12-08
author: akhila
topic: software-design
coverAlt: "A long word on a narrow card"
---

The class AbstractSingletonProxyFactoryBeanConfigurationResolverRegistryInitializer has a very long name,
and so does `AbstractSingletonProxyFactoryBeanConfigurationResolverRegistryInitializerDelegate` in code.
A URL can be long too: https://example.com/a/very/long/path/that/never/breaks/on/its/own/because/it/has/no/spaces/at/all/anywhere.

## AbstractSingletonProxyFactoryBeanConfigurationResolverRegistry

![A wide box](./diagrams/flow.png)

```sh
docker run --rm -it --name a-very-long-container-name-for-testing -e SOME_VERY_LONG_ENVIRONMENT_VARIABLE=some-very-long-value-that-goes-on -v /a/very/long/host/path:/a/very/long/container/path registry.example.com/team/image:1.2.3 --flag-one --flag-two
```

## Sources

- [Example](https://example.com/a/very/long/path/that/never/breaks/on/its/own/because/it/has/no/spaces)
