package dev.kevindubois.demo.signup;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

/**
 * REST endpoints backing the storefront trial signup funnel and live conversion
 * telemetry card on the factory control room dashboard.
 */
@Path("/api/signup")
@Produces(MediaType.APPLICATION_JSON)
public class SignupResource {

    @Inject
    SignupService signupService;

    public record StartRequest(String email, String plan) {
    }

    public record CompleteRequest(String sessionId, String email, String plan) {
    }

    @POST
    @Path("/start")
    @Consumes(MediaType.APPLICATION_JSON)
    public SignupService.SignupSession start(StartRequest request) {
        String email = request != null ? request.email() : null;
        String plan = request != null ? request.plan() : null;
        return signupService.startSignup(email, plan);
    }

    @POST
    @Path("/complete")
    @Consumes(MediaType.APPLICATION_JSON)
    public SignupService.SignupCompletionResult complete(CompleteRequest request) {
        String sessionId = request != null ? request.sessionId() : null;
        String email = request != null ? request.email() : null;
        String plan = request != null ? request.plan() : null;
        return signupService.completeSignup(sessionId, email, plan);
    }

    @GET
    @Path("/stats")
    public SignupService.SignupStats stats() {
        return signupService.stats();
    }
}
