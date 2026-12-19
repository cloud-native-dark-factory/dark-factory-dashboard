package dev.kevindubois.demo;

import dev.kevindubois.demo.signup.SignupService;
import io.quarkus.runtime.Startup;
import io.quarkus.scheduler.Scheduled;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Built-in synthetic load generator that drives both HTTP health/API traffic
 * ({@code /api/status}, {@code /api/user}) and realistic multi-step trial
 * signup funnel journeys ({@code /api/signup/start} -> {@code /api/signup/complete}).
 *
 * <p>When {@code load.generator.target-url} is set (for example an HTTPRoute
 * URL), funnel journeys execute over HTTP; otherwise they invoke the local pod's
 * resources directly so every stable and canary pod emits cohort Prometheus
 * counters for the 5-second PodMonitor.
 */
@Startup
@ApplicationScoped
public class LoadGeneratorService {

    private static final Logger LOG = Logger.getLogger(LoadGeneratorService.class);
    private static final double BASELINE_FUNNEL_COMPLETION_PROB = 0.42;
    private static final double SINGLE_STEP_FUNNEL_COMPLETION_PROB = 0.54;
    private static final double NEUTRAL_FUNNEL_COMPLETION_PROB = 0.41;
    private static final double SIMPLE_EMAIL_SHARE = 0.30;
    private static final String[] SIMPLE_NAMES = {"alice", "bob", "sam", "mia", "leo", "zoe"};
    private static final String[] PLANS = {"developer-trial", "team-sandbox", "enterprise-preview"};

    @Inject
    MetricsResource metricsResource;

    @Inject
    UserResource userResource;

    @Inject
    SignupService signupService;

    @ConfigProperty(name = "load.generator.enabled", defaultValue = "true")
    boolean enabled;

    @ConfigProperty(name = "load.generator.requests.per.second", defaultValue = "15")
    int requestsPerSecond;

    @ConfigProperty(name = "load.generator.signups.per.second", defaultValue = "4")
    int signupsPerSecond;

    @ConfigProperty(name = "load.generator.target-url", defaultValue = "")
    Optional<String> targetUrl;

    @ConfigProperty(name = "app.variant", defaultValue = "baseline")
    String appVariant;

    @ConfigProperty(name = "load.generator.funnel.completion-rate")
    Optional<Double> funnelCompletionOverride;

    private final ExecutorService executorService = Executors.newFixedThreadPool(8);
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(2))
            .build();
    private final AtomicLong totalGeneratedRequests = new AtomicLong(0);
    private volatile boolean initialized = false;

    @Scheduled(every = "1s", delay = 1, delayUnit = java.util.concurrent.TimeUnit.SECONDS)
    void generateLoad() {
        if (!enabled || metricsResource == null || userResource == null || signupService == null) {
            return;
        }

        String httpTarget = targetUrl.orElse("").trim().replaceAll("/+$", "");

        if (!initialized) {
            initialized = true;
            LOG.infof("Load generator started: %d api req/s + %d signup journeys/s (target=%s)",
                    requestsPerSecond, signupsPerSecond, httpTarget.isEmpty() ? "in-process" : httpTarget);
        }

        for (int i = 0; i < requestsPerSecond; i++) {
            CompletableFuture.runAsync(() -> {
                try {
                    if (ThreadLocalRandom.current().nextDouble() < 0.2) {
                        int userId = ThreadLocalRandom.current().nextInt(1, 11);
                        userResource.getUser(String.valueOf(userId));
                    } else {
                        metricsResource.getStatus();
                    }
                    long count = totalGeneratedRequests.incrementAndGet();
                    if (count % 1000 == 0) {
                        LOG.infof("Load generator milestone: %d total requests generated", count);
                    }
                } catch (Exception e) {
                    LOG.debugf("Load generator API request failed: %s", e.getMessage());
                }
            }, executorService);
        }

        for (int i = 0; i < signupsPerSecond; i++) {
            CompletableFuture.runAsync(() -> runSignupJourney(httpTarget), executorService);
        }
    }

    private double effectiveCompletionProb() {
        if (funnelCompletionOverride != null && funnelCompletionOverride.isPresent()) {
            return Math.max(0.0, Math.min(1.0, funnelCompletionOverride.get()));
        }
        if ("single-step".equalsIgnoreCase(appVariant)) {
            return SINGLE_STEP_FUNNEL_COMPLETION_PROB;
        }
        if ("neutral".equalsIgnoreCase(appVariant)) {
            return NEUTRAL_FUNNEL_COMPLETION_PROB;
        }
        return BASELINE_FUNNEL_COMPLETION_PROB;
    }

    private void runSignupJourney(String httpTarget) {
        try {
            ThreadLocalRandom rng = ThreadLocalRandom.current();
            String email = generateRealisticEmail(rng);
            String plan = PLANS[rng.nextInt(PLANS.length)];
            boolean completesFunnel = rng.nextDouble() < effectiveCompletionProb();

            if (httpTarget.isEmpty()) {
                SignupService.SignupSession session = signupService.startSignup(email, plan);
                if (completesFunnel) {
                    signupService.completeSignup(session.sessionId(), email, plan);
                }
            } else {
                String startPayload = "{\"email\":\"" + email + "\",\"plan\":\"" + plan + "\"}";
                HttpRequest startReq = HttpRequest.newBuilder(URI.create(httpTarget + "/api/signup/start"))
                        .timeout(Duration.ofSeconds(2))
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(startPayload))
                        .build();
                HttpResponse<String> startResp = httpClient.send(startReq, HttpResponse.BodyHandlers.ofString());
                if (startResp.statusCode() == 200 && completesFunnel) {
                    String sessionId = extractSessionId(startResp.body());
                    String completePayload = "{\"sessionId\":\"" + sessionId + "\",\"email\":\""
                            + email + "\",\"plan\":\"" + plan + "\"}";
                    HttpRequest completeReq = HttpRequest.newBuilder(URI.create(httpTarget + "/api/signup/complete"))
                            .timeout(Duration.ofSeconds(2))
                            .header("Content-Type", "application/json")
                            .POST(HttpRequest.BodyPublishers.ofString(completePayload))
                            .build();
                    httpClient.send(completeReq, HttpResponse.BodyHandlers.discarding());
                }
            }
        } catch (Exception e) {
            LOG.debugf("Synthetic signup journey failed: %s", e.getMessage());
        }
    }

    private static String generateRealisticEmail(ThreadLocalRandom rng) {
        if (rng.nextDouble() < SIMPLE_EMAIL_SHARE) {
            return SIMPLE_NAMES[rng.nextInt(SIMPLE_NAMES.length)] + "@darkfactory.dev";
        }
        int id = rng.nextInt(1, 100_000);
        return switch (rng.nextInt(3)) {
            case 0 -> "user-" + id + "@darkfactory.dev";
            case 1 -> "jane.doe" + id + "@darkfactory.dev";
            default -> "dev+trial" + id + "@darkfactory.dev";
        };
    }

    private static String extractSessionId(String body) {
        if (body == null) {
            return "";
        }
        int idx = body.indexOf("\"sessionId\":\"");
        if (idx < 0) {
            return "";
        }
        int start = idx + 13;
        int end = body.indexOf('"', start);
        return end > start ? body.substring(start, end) : "";
    }

    public long getTotalGeneratedRequests() {
        return totalGeneratedRequests.get();
    }

    public boolean isEnabled() {
        return enabled;
    }

    public int getRequestsPerSecond() {
        return requestsPerSecond;
    }
}
