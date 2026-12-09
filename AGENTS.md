# Agent Instructions: dark-factory-dashboard

Repository: `cloud-native-dark-factory/dark-factory-dashboard` (local workspace directory `argo-rollouts-quarkus-demo/`, currently publishing `ghcr.io/cloud-native-dark-factory/argo-rollouts-quarkus-demo` pending Phase 0 image-name alignment).

Quarkus canary target, storefront, and factory control room UI for the AI-powered dark factory. It serves the web UI with Qute, exposes health and Prometheus business/HTTP metrics, and ships scenario images used to verify the agents end to end. Keep the UI server-rendered (Qute + lightweight browser JS, built with Jib and no Node/React bundler) so sandbox repairs and CI image builds finish quickly on stage. This is an experimental project: prioritize simplicity over backwards compatibility.

## Overview

The app is the canary deployment target for `rollouts-plugin-metric-ai` and `kubernetes-agent`. The GitHub Actions workflow builds four images from the same source:

- `v1.stable` — healthy baseline
- `v2.nullpointer` — `NullPointerException` on 20% of user lookups
- `v3.memoryleak` — 1MB allocated per request, latency climbs with heap
- `v4.latency` — latency drift after a 20-second grace period, clean logs

The flags are compiled into each image. They are not runtime configuration.

## Stack

Java 25, Quarkus 4.x with REST endpoints, a Qute dashboard, and a built-in load generator.

## Development

```bash
./mvnw quarkus:dev
```

Dev UI: `http://localhost:8080/q/dev/`

## Building and Deploying

Scenario images are built and pushed by [`.github/workflows/build-scenario-images.yml`](.github/workflows/build-scenario-images.yml) on every push to `main`. Do not build them by hand unless you are debugging the workflow.

The running image is a line in `progressive-delivery/workloads/quarkus-rollouts-demo/base/rollout.yaml`. Change it, commit, and push; Argo CD syncs it. The rolling update is the demo, so there is nothing to restart manually.

For a quick local iteration on the dashboard, push a `:main` image and point the rollout at it:

```bash
quarkus build --no-tests && quarkus image push --also-build
```

## Load generation

Each pod generates 300 requests per second against itself: 80% to `/api/status`, 20% to `/api/user`. Configuration lives under `load.generator.*` in `application.properties`. This is what gives the agent enough samples during the first canary pause.

## Dashboard

The dashboard calls the agent for rollout control (`POST /api/rollout/promote` and `/abort`) through `KUBERNETES_AGENT_URL`. It renders the decision card, the decision-model grader verdict, pause-gate buttons, and the activity feed. Keep the UI aligned with the agent response contract rather than duplicating logic here.

## Testing

Always write tests for new features. Use `@QuarkusTest` for integration tests.

## Resources

- [Quarkus](https://quarkus.io/guides/)
- [Argo Rollouts](https://argo-rollouts.readthedocs.io/)
