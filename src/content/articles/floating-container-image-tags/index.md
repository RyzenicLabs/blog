---
title: "Floating image tags: how a redeploy can pull a breaking major version"
description: "A Docker tag is a movable pointer, not a version. Here is when Compose re-resolves it, why that can ship a new major release, and how digest pinning stops it."
tags:
  - "docker"
  - "docker-compose"
  - "containers"
  - "devops"
coverAlt: "A shipping box drifts away on a balloon tied to a latest tag, while a second box stays anchored next to a sha256 chip."
coverMotif: "flow"
author: akhila
aiDrafted: true
draft: false
topic: devops
date: 2026-12-23
---

A tag like `ledgerd:latest` or `ledgerd:3` does not name an image. It is a pointer the publisher can move to a different image at any time, and Docker follows it whenever it pulls. When a publisher moves that pointer to a new major release and your host pulls on its next deploy, a service that ran fine yesterday can fail on startup with config it no longer understands. The fix is to pin by digest and move the pin on purpose, through a reviewed change.

## A tag is a pointer the publisher can move

**The registry treats a tag as a mutable name for a manifest, and a digest as the manifest's identity.** The OCI distribution spec defines a tag as "a custom, human-readable pointer to a manifest". A manifest digest can have zero, one or many tags referencing it. A publisher pushes a new manifest under an existing tag, and from then on every client that asks for that tag gets the new one.

This is how most images are released. A single build of version 4.0.0 is pushed and tagged `4.0.0`, `4.0`, `4` and `latest`. The `latest` tag was on 3.9.2 a minute earlier. Nothing in the reference `ledgerd:latest` tells you which major version you will get. Renovate's documentation says it bluntly: "Docker's tags are not immutable versions, even if tags look like a version."

A major-only tag such as `ledgerd:3` is safer but still floats. It moves on every 3.x release. That includes minor releases that deprecate settings or change defaults, and rebuilds of the same version on a newer base image.

## How a tag turns into a running container

A tag is resolved to a digest only at pull time. After that, everything local works with the image ID the pull produced. So the questions that matter are when a pull happens and what happens to running containers afterwards.

![Top to bottom: compose up resolves the latest tag at the registry, gets a 4.0.0 digest, and the new container, mounted on the old 3.9.2 data volume, rejects the old config](./diagrams/tag-resolution.png)

### What a pull actually does

When the engine pulls `ledgerd:latest`, it asks the registry for the manifest at `/v2/<name>/manifests/latest`. The registry answers with the manifest that tag currently points to and its digest in the `Docker-Content-Digest` header. For a multi-platform image that manifest is an index listing one manifest per platform. The engine picks the one for its platform, downloads any layers it lacks, and moves the local `ledgerd:latest` name to the new image. The old image stays on disk, untagged, until it is pruned.

### Restarting a container never pulls

`docker restart` and `docker compose restart` stop and start the existing container. A container is bound to an image ID when it is created, so a restart reuses exactly the bits it ran before, whatever the tag now points to. That is why a plain restart is safe and a "restart" in the operational sense often is not. Redeploying, rebooting into a provisioning script, or running on a fresh host all go through `create` again.

### When Compose re-resolves the tag

`docker compose up` decides whether to pull from the service's `pull_policy`. The policies and their effect on floating tags:

| `pull_policy` | When Compose contacts the registry | Risk with a floating tag |
|---|---|---|
| `missing` (default) | Only if the image is not cached | Low on a long-lived host (except `latest`, see below), high on new hosts and after `docker image prune -a` |
| `always` | Every `up` | Every deploy can change the version |
| `daily`, `weekly`, `every_12h` | When the last pull is older than the interval | The version changes on whichever deploy comes after the interval |
| `never` | Never; fails if the image is not cached | None, but new hosts cannot start |

The default has one exception that catches people. The Compose spec states: "The `latest` tag is always pulled even when the `missing` pull policy is used." So a service written as `image: ledgerd` or `image: ledgerd:latest` behaves as `always` in practice. Running `docker compose up -d` to apply an unrelated environment change can also pull a new major release.

Once the pull lands, `up` compares each service's configuration and image against its running container. If the image changed, Compose "picks up the changes by stopping and recreating the containers", keeping mounted volumes. The new binary starts against your old config file and your old data volume. If 4.0 renamed a config key, dropped an environment variable or changed its on-disk format, the container exits or, worse, starts and migrates your data one way.

### Pinning by digest

A reference can carry a digest instead of, or as well as, a tag. The Compose image format is `[<registry>/][<project>/]<image>[:<tag>|@<digest>]`. When pulling by digest, Docker fetches exactly that manifest and the client can verify the content against the hash, so the bits cannot change underneath you.

```yaml
services:
  ledger:
    image: registry.example.com/ledgerd:3.9.2@sha256:0ed5d5928d4737458944eb604cc8509e245c3e19d02ad83935398bc4b991aac7
    volumes:
      - ledger-data:/var/lib/ledgerd
volumes:
  ledger-data:
```

The tag in `3.9.2@sha256:…` is there for humans and update tools. It is the form Renovate writes and reads, so a reviewer sees the version and the digest together. To get the digest of what a tag points to right now, inspect it at the registry:

```sh
docker buildx imagetools inspect registry.example.com/ledgerd:3.9.2
```

The `Digest:` line at the top is the digest of whatever the tag points to; for a multi-platform image that is the index, which works on every platform the image supports. Pin that one unless you specifically want to lock a single architecture.

## Where pinning breaks, and where floating breaks

Neither approach removes risk. Each moves it to a different place, so you choose which failure you would rather handle.

### Costs of pinning

- **No silent security fixes.** The `docker pull` reference warns that with a digest, Docker will not pull updated versions of the image, and those may include security updates. A pin nobody bumps turns into a stale image full of CVEs.
- **Rebuilds of the same version are ignored.** Publishers often re-push `3.9.2` on a patched base image. The digest changes and the version number does not. Only a tool that tracks digests notices.
- **Pins can disappear.** If a publisher deletes a manifest, the spec says requests for that digest return 404. Mirror the images you depend on into your own registry if that matters.
- **Platform-specific digests.** Pinning a per-platform manifest instead of the index works on one architecture and fails on the other, for example when an arm64 laptop runs a pin copied from an amd64 server.

### Costs of floating

- **The version is decided by timing.** Two hosts deployed an hour apart can run different majors from the same Compose file.
- **Rollback is guesswork.** After a bad pull, the old image is untagged and possibly pruned. You need the previous digest, and with a floating tag you never wrote it down.
- **Stateful services fail one way.** A database or broker that upgrades its data format on startup may not run the old version against the migrated volume. Rolling back the image does not roll back the data.

### Making pinned updates cheap

Pinning only works if moving the pin is routine. Renovate supports Compose files, Dockerfiles and Kubernetes manifests. With digest pinning on (the `docker:pinDigests` preset, part of `config:best-practices`), it opens a pull request whenever the tag behind a pin gets a new digest, and separately when a newer version tag appears.

```json
{
  "extends": ["config:best-practices"],
  "packageRules": [
    {
      "matchDatasources": ["docker"],
      "matchUpdateTypes": ["digest", "patch"],
      "automerge": true
    },
    {
      "matchDatasources": ["docker"],
      "matchUpdateTypes": ["major"],
      "labels": ["breaking-upgrade"]
    }
  ]
}
```

This splits the stream. Rebuilds and patches merge on their own after CI passes. Majors wait for a person who reads the release notes and migrates config in the same commit that bumps the image. Renovate keeps the precision you chose (a `1.1` pin is offered `1.2`, not `1.2.0`) and treats suffixes such as `-alpine` as compatibility markers it will not change.

A safe major upgrade then follows a fixed order:

1. Read the upgrade notes and list config keys, environment variables and data-format changes.
2. Back up or snapshot the volumes of stateful services.
3. Change the config and the pinned reference in one commit.
4. Deploy to a staging host from that commit, which pulls the exact digest under review.
5. Promote the same digest to production; roll back by reverting the commit.

## When to pin, and when floating is fine

**Pin by digest anything that runs unattended or holds state.** In those cases the cost of a surprise upgrade is an outage or a migrated volume. Floating tags still have a place where a surprise is cheap and freshness is worth more.

Floating tags are reasonable for throwaway dev containers, CI jobs that want the newest toolchain and fail loudly, and base images in a Dockerfile you rebuild and test on every change anyway. Even there, prefer a major tag like `ledgerd:3` to `latest`. With `latest`, the Compose default policy pulls on every `up`.

Check your own case:

- The service keeps data on a volume: pin by digest, and upgrade majors only by hand.
- Hosts are rebuilt, autoscaled or pruned: pin, because `missing` does not protect you on a fresh cache.
- Any service uses `latest` or no tag: it pulls on every `up`, even under the default `missing` policy.
- You pin but have no update bot: schedule digest bumps, or the pins will go stale.
- You need to know what ran last Tuesday: only a digest in version control answers that.
- It is a local experiment you will delete tomorrow: a floating tag is fine.

## Sources

- [Compose file reference: container specification (`image`, `pull_policy`)](https://docs.docker.com/reference/compose-file/container-spec/)
- [docker compose up CLI reference](https://docs.docker.com/reference/cli/docker/compose/up/)
- [docker image pull CLI reference](https://docs.docker.com/reference/cli/docker/image/pull/)
- [Docker Hardened Images: image digests](https://docs.docker.com/dhi/core-concepts/digests/)
- [OCI Distribution Specification](https://github.com/opencontainers/distribution-spec/blob/main/spec.md)
- [Renovate: Docker](https://docs.renovatebot.com/docker/)
