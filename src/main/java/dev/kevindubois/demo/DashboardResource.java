package dev.kevindubois.demo;

import io.quarkus.qute.Template;
import io.quarkus.qute.TemplateInstance;
import io.vertx.ext.web.RoutingContext;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import org.eclipse.microprofile.config.inject.ConfigProperty;

/**
 * Factory control room UI at {@code /dashboard}. Displays live HTTPRoute
 * weights, signup conversion metrics, System One decision probabilities,
 * pause-gate controls, and sandbox remediation streams.
 */
@Path("/dashboard")
public class DashboardResource {

    @Inject
    Template dashboard;

    @Inject
    RoutingContext routingContext;

    @ConfigProperty(name = "app.version", defaultValue = "1.0.0")
    String appVersion;

    @ConfigProperty(name = "app.variant", defaultValue = "baseline")
    String appVariant;

    @ConfigProperty(name = "scenario.mode", defaultValue = "happy")
    String scenarioMode;

    @GET
    @Produces(MediaType.TEXT_HTML)
    public TemplateInstance get() {
        routingContext.response().putHeader("Cache-Control", "no-cache");
        return dashboard
                .data("version", appVersion)
                .data("variant", appVariant)
                .data("scenario", scenarioMode);
    }
}
