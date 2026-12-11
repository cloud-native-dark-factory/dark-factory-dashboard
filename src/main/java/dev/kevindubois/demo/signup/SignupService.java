package dev.kevindubois.demo.signup;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;

/**
 * Multi-step trial signup funnel instrumented with Micrometer/Prometheus
 * counters ({@code signup_attempts_total}, {@code signup_completed_total}) and
 * step latency histograms ({@code signup_step_duration_seconds}).
 *
 * <p>When {@code enable.silent.signup.bug} is true (the {@code v5.silent-signup}
 * scenario), HTTP endpoints still return 200 OK with clean logs and passing
 * health checks, while an overly strict email check silently drops ~70% of
 * real-world confirmations so canary conversion drops to ~12% in Prometheus
 * (breaching the 30% SLO).
 */
@ApplicationScoped
public class SignupService {

    private static final Logger LOG = Logger.getLogger(SignupService.class);
    private static final int MAX_TRACKED_SESSIONS = 2000;
    public static final double SLO_CONVERSION_RATE_PCT = 30.0;
    // Overly strict validation used by the silent-signup regression: accepts simple
    // alphabetic emails like "alice@example.com" (passing naive unit tests), but
    // silently drops real-world addresses containing dots, hyphens, digits, or '+' tags.
    private static final Pattern STRICT_ALPHA_EMAIL = Pattern.compile("^[a-zA-Z]+@[a-zA-Z]+\\.[a-zA-Z]{2,}$");

    @Inject
    MeterRegistry registry;

    @ConfigProperty(name = "app.version", defaultValue = "1.0.0")
    String appVersion;

    @ConfigProperty(name = "app.variant", defaultValue = "baseline")
    String appVariant;

    @ConfigProperty(name = "enable.silent.signup.bug", defaultValue = "false")
    boolean silentSignupBugEnabled;

    private final Map<String, SignupSession> activeSessions = new ConcurrentHashMap<>();
    private final AtomicLong attemptsCount = new AtomicLong(0);
    private final AtomicLong completedCount = new AtomicLong(0);

    private Counter attemptsCounter;
    private Counter completedCounter;
    private Timer startTimer;
    private Timer completeTimer;

    @PostConstruct
    void init() {
        attemptsCounter = Counter.builder("signup_attempts_total")
                .description("Total trial signup funnel attempts started")
                .tag("app", "dark-factory-dashboard")
                .tag("variant", appVariant)
                .register(registry);

        completedCounter = Counter.builder("signup_completed_total")
                .description("Total trial signups confirmed and completed")
                .tag("app", "dark-factory-dashboard")
                .tag("variant", appVariant)
                .register(registry);

        startTimer = Timer.builder("signup_step_duration_seconds")
                .description("Duration of each step in the signup funnel")
                .tag("step", "start")
                .tag("variant", appVariant)
                .publishPercentiles(0.5, 0.95, 0.99)
                .publishPercentileHistogram()
                .register(registry);

        completeTimer = Timer.builder("signup_step_duration_seconds")
                .description("Duration of each step in the signup funnel")
                .tag("step", "complete")
                .tag("variant", appVariant)
                .publishPercentiles(0.5, 0.95, 0.99)
                .publishPercentileHistogram()
                .register(registry);
    }

    public SignupSession startSignup(String email, String plan) {
        long startNanos = System.nanoTime();
        String safeEmail = (email == null || email.isBlank()) ? "dev@example.com" : email.trim();
        String safePlan = (plan == null || plan.isBlank()) ? "developer-trial" : plan.trim();
        String sessionId = UUID.randomUUID().toString();

        attemptsCounter.increment();
        attemptsCount.incrementAndGet();

        SignupSession session = new SignupSession(sessionId, safeEmail, safePlan, appVariant, "started");
        if (activeSessions.size() >= MAX_TRACKED_SESSIONS) {
            activeSessions.clear();
        }
        activeSessions.put(sessionId, session);

        startTimer.record(Duration.ofNanos(Math.max(1L, System.nanoTime() - startNanos)));
        LOG.debugf("POST /api/signup/start 200 OK session=%s plan=%s variant=%s", sessionId, safePlan, appVariant);
        return session;
    }

    public SignupCompletionResult completeSignup(String sessionId, String email, String plan) {
        long startNanos = System.nanoTime();
        SignupSession session = sessionId != null ? activeSessions.remove(sessionId) : null;
        String resolvedEmail = session != null ? session.email()
                : ((email == null || email.isBlank()) ? "dev@example.com" : email.trim());
        String resolvedPlan = session != null ? session.plan()
                : ((plan == null || plan.isBlank()) ? "developer-trial" : plan.trim());

        boolean confirmed = confirmRegistration(sessionId, resolvedEmail, resolvedPlan);
        if (confirmed) {
            completedCounter.increment();
            completedCount.incrementAndGet();
        }

        completeTimer.record(Duration.ofNanos(Math.max(1L, System.nanoTime() - startNanos)));
        // Intentionally clean INFO/DEBUG log with HTTP 200 semantics even when silent bug is active
        LOG.debugf("POST /api/signup/complete 200 OK session=%s plan=%s", sessionId, resolvedPlan);
        return new SignupCompletionResult(
                sessionId != null ? sessionId : UUID.randomUUID().toString(),
                resolvedEmail,
                resolvedPlan,
                appVariant,
                "accepted",
                confirmed);
    }

    /**
     * Confirms a signup registration. Under the {@code v5.silent-signup}
     * scenario flag, an overly strict email check silently drops confirmations
     * for addresses containing dots, hyphens, digits, or '+' tags (~70% of live
     * traffic) while returning HTTP 200 with clean logs and passing simple
     * alphabetic unit-test inputs like {@code alice@example.com}.
     */
    boolean confirmRegistration(String sessionId, String email, String plan) {
        if (email == null || email.isBlank()) {
            return false;
        }
        if (silentSignupBugEnabled) {
            return STRICT_ALPHA_EMAIL.matcher(email).matches();
        }
        return true;
    }

    public SignupStats stats() {
        long attempts = attemptsCount.get();
        long completed = completedCount.get();
        double conversionRatePct = attempts > 0 ? (100.0 * completed) / attempts : 0.0;
        boolean healthy = attempts < 30 || conversionRatePct >= SLO_CONVERSION_RATE_PCT;
        return new SignupStats(
                attempts,
                completed,
                Math.round(conversionRatePct * 10.0) / 10.0,
                SLO_CONVERSION_RATE_PCT,
                appVariant,
                appVersion,
                healthy);
    }

    public boolean isSilentSignupBugEnabled() {
        return silentSignupBugEnabled;
    }

    public record SignupSession(String sessionId, String email, String plan, String variant, String status) {
    }

    public record SignupCompletionResult(
            String sessionId,
            String email,
            String plan,
            String variant,
            String status,
            boolean confirmed
    ) {
    }

    public record SignupStats(
            long attempts,
            long completed,
            double conversionRatePct,
            double sloPct,
            String variant,
            String version,
            boolean healthy
    ) {
    }
}
