# Argo Rollouts AI Plugin - Demo Application

[![Build and Push](https://github.com/cloud-native-dark-factory/dark-factory-dashboard/actions/workflows/build.yml/badge.svg)](https://github.com/cloud-native-dark-factory/dark-factory-dashboard/actions/workflows/build.yml)

A demonstration application showcasing AI-powered progressive delivery with Argo Rollouts. This Quarkus-based application integrates with the Argo Rollouts AI Plugin to enable autonomous canary deployment analysis and automated remediation.

## Quick Links

- **[Deployment Guide](DEPLOYMENT.md)** - Complete installation and setup instructions
- **[Demo Script](DEMO_SCRIPT.md)** - Conference presentation guide with step-by-step demo flows
- **[AI Plugin](https://github.com/argoproj-labs/rollouts-plugin-metric-ai)** - Metric provider plugin documentation
- **[Kubernetes Agent](https://github.com/cloud-native-dark-factory/kubernetes-aiops-agent)** - Autonomous AI agent documentation

## Architecture

The application serves the trial signup storefront at `/` and the live Dark Factory Control Room at `/dashboard`, instrumented with Micrometer HTTP and signup funnel counters scraped every 5 seconds into Prometheus/Thanos.

```mermaid
%%{init: {'look':'handDrawn','theme':'neutral','themeVariables': {'lineColor':'#4A4035','fontFamily':'ui-sans-serif, system-ui'}}}%%
flowchart LR
    APP["dark-factory-dashboard<br/>Storefront / + Control Room /dashboard<br/>/q/health + /q/metrics + funnel load"]
    GW["Gateway API HTTPRoute<br/>10% -> 60% -> 100%"]
    RO["Argo Rollouts<br/>Rollout + Experiment"]
    PM["5s PodMonitor<br/>Thanos / Prometheus"]
    PL["rollouts-plugin-metric-ai<br/>POST /analyze"]
    KA["kubernetes-agent<br/>Parallel gather + LLM<br/>+ Ollaya decision model"]
    RA["sandbox-coding-agent<br/>A2A -> Sandbox pod<br/>offline ./mvnw test"]
    GH[("GitHub<br/>PR or triage issue")]

    GW --> APP
    RO --> GW
    APP --> PM
    RO --> PL --> KA
    PM --> KA
    KA -.->|async rollback<br/>with repoUrl| RA --> GH

    style APP fill:#EFF6FF,stroke:#2563EB,stroke-width:2px
    style GW fill:#E0F2FE,stroke:#0284C7
    style RO fill:#E4D4F4,stroke:#6B5A8F
    style PM fill:#E0F2FE,stroke:#0284C7
    style PL fill:#F8D8E8,stroke:#9B5A7A
    style KA fill:#FFE4CC,stroke:#B87333,stroke-width:2px
    style RA fill:#DBEAFE,stroke:#2563EB
    style GH fill:#D8F0D8,stroke:#3D7A3D
```

## Key Features

### Progressive Delivery with AI Analysis

The canary analysis runs on the deployment's own logs and metrics. The agent compares stable with canary and decides whether to promote or roll back.

### Autonomous Decision Making

Unlike traditional metric-based analysis that relies on static thresholds, the AI agent uses large language models to understand context, identify patterns, and make nuanced decisions about deployment health.

### Automated Remediation

When issues are detected, the Kubernetes Agent delegates to the remediation agent, which opens a GitHub pull request with the fix and its test evidence for a patchable code bug, or an issue with investigation steps for an operational problem.

### Pre-Built Scenario Images

The application provides pre-built container images with different behaviors for progressive delivery, silent business regression, and A/B experimentation demos:

- `v1.stable` (`ghcr.io/cloud-native-dark-factory/dark-factory-dashboard:v1.stable`): healthy baseline with ~42% trial signup conversion
- `v2.nullpointer` (`ghcr.io/cloud-native-dark-factory/dark-factory-dashboard:v2.nullpointer`): `NullPointerException` on 20% of user lookups
- `v3.memoryleak` (`ghcr.io/cloud-native-dark-factory/dark-factory-dashboard:v3.memoryleak`): memory leak causing gradual latency and heap degradation
- `v4.latency` (`ghcr.io/cloud-native-dark-factory/dark-factory-dashboard:v4.latency`): progressive latency drift with clean logs (metrics-only regression)
- `v5.silent-signup` (`ghcr.io/cloud-native-dark-factory/dark-factory-dashboard:v5.silent-signup`): HTTP 200 and clean logs while overly strict email validation drops real-world signup conversion to ~13%, breaching the 30% SLO in `dark-factory-spec.yaml`
- `v6.single-step` (`ghcr.io/cloud-native-dark-factory/dark-factory-dashboard:v6.single-step`): streamlined 1-click instant trial activation experiment variant (~54% conversion, +12pp over baseline)
- `v6.neutral` (`ghcr.io/cloud-native-dark-factory/dark-factory-dashboard:v6.neutral`): neutral experiment variant (~41% conversion) used to verify clean experiment discard when a candidate fails to meet `minLift`

Bug scenarios and variants are compiled into each image at build time via `.github/workflows/build-scenario-images.yml`. Switch scenarios by changing the active image line in `dark-factory-gitops/workloads/quarkus-rollouts-demo/base/rollout.yaml`. See [SCENARIOS.md](SCENARIOS.md) for details.

## Technology Stack

- Quarkus 4.x and Java 25
- Server-rendered Qute templates and lightweight static browser JS (no Node or React bundler)
- `quarkus-container-image-jib` for daemonless unprivileged container builds (`ubi10/openjdk-25-runtime:1.24`)
- SmallRye Health (`/q/health`) and Micrometer Prometheus metrics (`/q/metrics`)
- Argo Rollouts with Kubernetes Gateway API (`HTTPRoute`)

## CI/CD

The project uses GitHub Actions for automated builds and deployments:

- **Automated Scenario Builds**: Every push to `main` triggers builds of all four scenario images (see `.github/workflows/build-scenario-images.yml`)
- **Pull Request Validation**: PRs are built and tested automatically
- **Container Images**: Available at `ghcr.io/cloud-native-dark-factory/dark-factory-dashboard`
- **Dependency Management**: Dependabot automatically creates PRs for dependency updates

Container images are tagged with:
- `v1.stable`, `v2.nullpointer`, `v3.memoryleak`, `v4.latency` - Scenario-specific images
- `stable-latest`, `null-pointer-bug-latest`, `memory-leak-latest`, `latency-drift-latest` - Latest builds of each scenario

Merging to `main` also tags the stable build with an immutable `stable-<commit sha>` tag and opens a PR in
[dark-factory-gitops](https://github.com/cloud-native-dark-factory/dark-factory-gitops) pointing the demo rollout at that build. Merge the
PR and Argo CD rolls it out through the canary analysis. Scenario switching (`v2.nullpointer`, `v3.memoryleak`, …) stays a
one-line manifest edit. The manifest PR needs the `PROGRESSIVE_DELIVERY_TOKEN` repo secret: a token with contents
read/write and pull-request write access to `cloud-native-dark-factory/dark-factory-gitops`.

## Quick Start

### Prerequisites

- Java 25 or later
- Maven 3.8 or later
- Docker (for containerization)
- Kubernetes cluster (for deployment)

### Running Locally

Start the application in development mode with live coding enabled:

```bash
./mvnw quarkus:dev
```

The application will be available at:
- **Storefront**: http://localhost:8080/
- **Control Room Dashboard**: http://localhost:8080/dashboard
- **Health**: http://localhost:8080/q/health
- **Metrics**: http://localhost:8080/q/metrics
- **Dev UI**: http://localhost:8080/q/dev

### Building for Production

Build the application as a JAR:

```bash
./mvnw package
```

The runnable JAR will be created at `target/quarkus-app/quarkus-run.jar`.

Run the application:

```bash
java -jar target/quarkus-app/quarkus-run.jar
```

### Building Docker Images

Build a JVM-based Docker image:

```bash
docker build -f src/main/docker/Dockerfile.jvm -t ghcr.io/cloud-native-dark-factory/dark-factory-dashboard:latest .
```

Build a native executable Docker image (requires GraalVM):

```bash
./mvnw package -Dnative -Dquarkus.native.container-build=true
docker build -f src/main/docker/Dockerfile.native -t ghcr.io/cloud-native-dark-factory/dark-factory-dashboard:native .
```

**Note**: For scenario-specific images, see the GitHub Actions workflow at `.github/workflows/build-scenario-images.yml` which automatically builds all four scenarios.

### Using the Makefile

The project includes a Makefile with common tasks:

```bash
# Show all available targets
make help

# Build the application
make build

# Build and push Docker image
make docker-build docker-push

# Run in dev mode
make dev

# Run tests
make test
```

## Deployment to Kubernetes

The demo app is deployed through GitOps: the rollout, AnalysisTemplate, and services live in the [progressive-delivery](../progressive-delivery) repository, and Argo CD syncs them into the cluster. To change the deployment, edit that repository and push — there are no manifests to apply from this repo. To watch the rollout:

```bash
kubectl argo rollouts get rollout quarkus-demo -n quarkus-demo --watch
```

For the full setup including Argo Rollouts and the AI plugin, see the [Deployment Guide](DEPLOYMENT.md) and the [progressive-delivery README](../progressive-delivery/README.md).

## Configuration

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `ROLLOUT_NAME` | quarkus-demo | Name of the Argo Rollout |
| `ROLLOUT_NAMESPACE` | quarkus-demo | Namespace of the Argo Rollout |
| `KUBERNETES_AGENT_URL` | http://kubernetes-agent... | URL of the Kubernetes Agent for A2A communication |
| `QUARKUS_HTTP_PORT` | 8080 | HTTP port for the application |

### Switching Between Scenarios

Bug scenarios are **baked into the container images** at build time, not configured via environment variables. The active image is a line in the `Rollout` manifest in the [progressive-delivery](../progressive-delivery) repository, so scenario changes go through Git:

```bash
cd ../progressive-delivery
# Uncomment the image line for the scenario you want, comment the current one
vim workloads/quarkus-rollouts-demo/base/rollout.yaml
git add . && git commit -m "demo: run the memory leak scenario" && git push
```

Argo CD syncs the new image and Argo Rollouts starts a canary. The available tags are:

| Image | Behaviour |
|---|---|
| `ghcr.io/cloud-native-dark-factory/dark-factory-dashboard:v1.stable` | Healthy baseline, 99% success |
| `ghcr.io/cloud-native-dark-factory/dark-factory-dashboard:v2.nullpointer` | NullPointerException on 20% of user lookups |
| `ghcr.io/cloud-native-dark-factory/dark-factory-dashboard:v3.memoryleak` | Allocates 1MB per request, latency climbs to 300ms |
| `ghcr.io/cloud-native-dark-factory/dark-factory-dashboard:v4.latency` | Latency drifts after 20s, no errors in logs |

See [SCENARIOS.md](SCENARIOS.md) for detailed information about each scenario.

## Demo Scenarios

Each rollout gets two analyses: one during the initial 10% pause, and one at 60% weight. Both must pass before full promotion.

### Scenario 1: Successful Deployment

Deploy a version and watch the AI analyze and promote it:

```bash
# In progressive-delivery: set the rollout image to v1.stable, commit, push
kubectl argo rollouts get rollout quarkus-demo -n quarkus-demo --watch
```

The AI analyzes the canary at 10% and 60% traffic, then promotes to 100% if healthy. Both measurements report a passed quality check in the dashboard.

### Scenario 2: Code Bug with Rollback and PR

Deploy the NullPointerException image and watch the AI detect and roll back:

```bash
# In progressive-delivery: set the rollout image to v2.nullpointer, commit, push
kubectl argo rollouts get rollout quarkus-demo -n quarkus-demo --watch
```

The logs show `NullPointerException` in the canary only. The analysis rolls back, then delegates to the remediation agent, which reproduces the bug, patches `UserResource`, runs the tests, and opens a pull request with the verification evidence.

### Scenario 3: Memory Leak with Rollback and Issue

Deploy the memory leak image. The canary allocates 1MB per request with no release, so heap and latency climb while the logs only carry vague warnings.

```bash
# In progressive-delivery: set the rollout image to v3.memoryleak, commit, push
kubectl argo rollouts get rollout quarkus-demo -n quarkus-demo --watch
```

This is an operational problem, not a patchable code defect, so the remediation agent opens an issue with the evidence and investigation steps instead of a pull request.

### Scenario 4: Metrics-Only Regression

Deploy a version that looks healthy at first and degrades slowly, showing why recurring analysis matters:

```bash
# In progressive-delivery: set the rollout image to v4.latency, commit, push
kubectl argo rollouts get rollout quarkus-demo -n quarkus-demo --watch
```

The canary adds no delay for the first 20 seconds of pod uptime, then adds 5ms per second of uptime to every request, capped at 250ms. An analysis early in the rollout sees baseline latency and passes. After 30-60 seconds of load the canary p95 latency is 2-5x the stable baseline and the analysis fails. There are no errors and no exceptions - the success rate stays at 99% and the logs stay clean, so only the latency metrics reveal the regression.

## Monitoring and Observability

### Health Checks

The application exposes health endpoints:

```bash
# Liveness probe
curl http://localhost:8080/q/health/live

# Readiness probe
curl http://localhost:8080/q/health/ready

# Full health check
curl http://localhost:8080/q/health
```

### Metrics

Prometheus-compatible metrics are available:

```bash
curl http://localhost:8080/q/metrics
```

Key metrics include:
- HTTP request counts and durations
- JVM memory and CPU usage
- Application-specific business metrics

### Dashboard

The application includes a web dashboard showing:
- Current deployment status
- Real-time metrics
- Rollout progress
- Analysis results
- The decision model's grader assessment (verdict, probability gauge, self-reported confidence)
- The agent activity feed, including grader verdicts, pause-gate holds, and model escalations

When the pause gate holds a rollout (the grader disputed the analysis), the
dashboard shows a pulsing traffic bar and Promote/Abort buttons in the decision
card. Both call the kubernetes-agent (`POST /api/rollout/promote` and
`POST /api/rollout/abort`), which drives the Argo Rollouts API.

Access the storefront at http://localhost:8080/ and the Control Room dashboard at http://localhost:8080/dashboard

## Troubleshooting

### Application Won't Start

Check the logs for errors:

```bash
# Local development
./mvnw quarkus:dev

# Kubernetes
kubectl logs -n quarkus-demo -l app=quarkus-demo
```

Common issues:
- Port 8080 already in use
- Missing dependencies
- Configuration errors

### Health Checks Failing

Verify the health endpoints:

```bash
curl http://localhost:8080/q/health/live
curl http://localhost:8080/q/health/ready
```

Check for:
- Application startup errors
- Resource constraints
- External dependency failures

### Metrics Not Available

Ensure the metrics endpoint is accessible:

```bash
curl http://localhost:8080/q/metrics
```

Verify:
- Micrometer is properly configured
- Prometheus annotations are present
- No network policies blocking access

## Contributing

This is a demonstration application for the Argo Rollouts AI Plugin. Contributions are welcome to improve the demo experience.

When contributing:
1. Follow the existing code style
2. Add tests for new features
3. Update documentation
4. Keep commits focused and well-described

## Related Projects

- **[Argo Rollouts](https://github.com/argoproj/argo-rollouts)**: Progressive delivery for Kubernetes
- **[rollouts-plugin-metric-ai](https://github.com/argoproj-labs/rollouts-plugin-metric-ai)**: AI-powered metric provider plugin
- **[kubernetes-agent](https://github.com/cloud-native-dark-factory/kubernetes-aiops-agent)**: Autonomous Kubernetes debugging agent
- **[Quarkus](https://quarkus.io)**: Supersonic Subatomic Java Framework

## License

This project is licensed under the Apache License 2.0.

## Support

For questions or issues:
- Check the [Deployment Guide](DEPLOYMENT.md) for setup help
- Review the [Demo Script](DEMO_SCRIPT.md) for usage examples
- Open an issue in the GitHub repository
- Consult the related project documentation
