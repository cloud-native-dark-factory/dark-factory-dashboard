package dev.kevindubois.demo;

import dev.kevindubois.demo.signup.SignupService;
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
 * Server-rendered Qute signup storefront at {@code /}. Users walk the trial
 * signup funnel here while {@code /dashboard} serves the factory control room.
 */
@Path("/")
public class StorefrontResource {

    @Inject
    Template storefront;

    @Inject
    SignupService signupService;

    @Inject
    RoutingContext routingContext;

    @ConfigProperty(name = "app.version", defaultValue = "1.0.0")
    String appVersion;

    @ConfigProperty(name = "app.variant", defaultValue = "baseline")
    String appVariant;

    @ConfigProperty(name = "scenario.mode", defaultValue = "success")
    String scenarioMode;

    @GET
    @Produces(MediaType.TEXT_HTML)
    public TemplateInstance get() {
        routingContext.response().putHeader("Cache-Control", "no-cache");
        return storefront
                .data("version", appVersion)
                .data("variant", appVariant)
                .data("singleStep", "single-step".equalsIgnoreCase(appVariant))
                .data("scenario", scenarioMode)
                .data("stats", signupService.stats());
    }
}
