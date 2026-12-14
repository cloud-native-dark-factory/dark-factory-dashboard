package dev.kevindubois.demo;

import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.rest.client.inject.RegisterRestClient;

/**
 * REST client for manual rollout control (Human Pause Gate promote/abort)
 * delegated to {@code kubernetes-agent}.
 */
@Path("/rollout")
@RegisterRestClient(configKey = "kubernetes-agent")
public interface KubernetesRolloutClient {

    @POST
    @Path("/promote")
    Response promote(@QueryParam("namespace") String namespace, @QueryParam("name") String name);

    @POST
    @Path("/abort")
    Response abort(@QueryParam("namespace") String namespace, @QueryParam("name") String name);
}
