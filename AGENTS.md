# Agent Instructions: dark-factory-dashboard

Repository: `cloud-native-dark-factory/dark-factory-dashboard` (local workspace directory `argo-rollouts-quarkus-demo/`, publishing `ghcr.io/cloud-native-dark-factory/dark-factory-dashboard`).

Quarkus canary target, storefront, and factory control room UI for the AI-powered dark factory. It serves the web UI with Qute, exposes health and Prometheus business/HTTP metrics, and ships scenario images used to verify the agents end to end. Keep the UI server-rendered (Qute + lightweight browser JS, built with Jib and no Node/React bundler) so sandbox repairs and CI image builds finish quickly on stage. This is an experimental project: prioritize simplicity over backwards compatibility.

## Overview

The app is the canary deployment target for `rollouts-plugin-metric-ai` and `kubernetes-agent`. The GitHub Actions workflow builds five images from the same source:

- `v1.stable` — healthy baseline (~42% trial signup conversion)
- `v2.nullpointer` — `NullPointerException` on 20% of user lookups
- `v3.memoryleak` — 1MB allocated per request, latency climbs with heap
- `v4.latency` — latency drift after a 20-second grace period, clean logs
- `v5.silent-signup` — HTTP 200, clean logs, passing `/q/health`, while overly strict email validation drops signup conversion to ~12% in Prometheus (`signup_completed_total`, breaching the 30% SLO)
- `v6.single-step` — Phase 5 winning experiment variant (`app.variant=single-step`): streamlined 1-step instant trial activation (~54% conversion, +12pp over baseline)
- `v6.neutral` — Phase 5 neutral experiment variant (`app.variant=neutral`, ~41% conversion) for testing clean discard when a candidate fails to beat `minLift`

The flags are compiled into each image. They are not runtime configuration.

## Routes

- `/` — Server-rendered Qute signup storefront (`StorefrontResource`, multi-step `/api/signup/start` and `/api/signup/complete` funnel instrumented with `signup_attempts_total`, `signup_completed_total`, and `signup_step_duration_seconds`).
- `/dashboard` — Animated Dark Factory Loop control room UI (`DashboardResource`) showing the clockwise Spec -> Coding Sandbox -> CI Preview -> GitOps -> Gateway API -> Stable/Canary -> Collectors -> Analysis LLM -> System One -> Policy Gate loop, live HTTP/conversion pills, System One probability rings, 4-step sandbox repair progress, Human Pause Gate buttons, and an opt-in Simulation Loop mode.

## Stack

Java 25, Quarkus 4.x with REST endpoints, Qute templates, plain static CSS/JS under `META-INF/resources/static/` (no Node/esbuild bundler), `quarkus-container-image-jib` for daemonless unprivileged builds, and a built-in synthetic funnel load generator.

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

The dashboard calls the agent for rollout control (`POST /api/rollout/promote` and `/abort`) through `KUBERNETES_AGENT_URL` and streams activity events via `/api/agent/events/stream` to drive the animated dark-factory loop, System One probability rings, 4-step sandbox progress, and pause-gate controls. Pod counts come directly from `/api/rollout/status` via the local Kubernetes client. Keep the UI aligned with the agent response contract rather than duplicating logic here.

## Testing

Always write tests for new features. Use `@QuarkusTest` for integration tests.

## Resources

- [Quarkus](https://quarkus.io/guides/)
- [Argo Rollouts](https://argo-rollouts.readthedocs.io/)
