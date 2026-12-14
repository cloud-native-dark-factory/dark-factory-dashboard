package dev.kevindubois.demo;

import dev.kevindubois.demo.model.AnalysisInfo;
import dev.kevindubois.demo.model.RolloutInfo;
import io.fabric8.kubernetes.api.model.GenericKubernetesResource;
import io.fabric8.kubernetes.client.KubernetesClient;
import io.fabric8.kubernetes.client.dsl.base.ResourceDefinitionContext;
import io.quarkus.logging.Log;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.eclipse.microprofile.rest.client.inject.RestClient;

import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

@Path("/api/rollout")
public class RolloutStatusResource {

    @Inject
    KubernetesClient kubernetesClient;

    @Inject
    @RestClient
    KubernetesRolloutClient kubernetesRolloutClient;

    @ConfigProperty(name = "rollout.name", defaultValue = "quarkus-demo")
    String rolloutName;

    @ConfigProperty(name = "rollout.namespace", defaultValue = "quarkus-demo")
    String rolloutNamespace;

    private static final ResourceDefinitionContext ROLLOUT_CONTEXT = new ResourceDefinitionContext.Builder()
            .withGroup("argoproj.io")
            .withVersion("v1alpha1")
            .withKind("Rollout")
            .withPlural("rollouts")
            .withNamespaced(true)
            .build();

    private static final ResourceDefinitionContext ANALYSIS_RUN_CONTEXT = new ResourceDefinitionContext.Builder()
            .withGroup("argoproj.io")
            .withVersion("v1alpha1")
            .withKind("AnalysisRun")
            .withPlural("analysisruns")
            .withNamespaced(true)
            .build();

    @GET
    @Path("/status")
    @Produces(MediaType.APPLICATION_JSON)
    public RolloutInfo getRolloutStatus() {
        try {
            GenericKubernetesResource rollout = kubernetesClient
                    .genericKubernetesResources(ROLLOUT_CONTEXT)
                    .inNamespace(rolloutNamespace)
                    .withName(rolloutName)
                    .get();

            if (rollout == null) {
                Log.warn("Rollout not found: " + rolloutName + " in namespace " + rolloutNamespace);
                return RolloutInfo.notFound();
            }

            RolloutInfo info = extractRolloutInfo(rollout);
            Log.debugf("Rollout status: phase=%s, canaryWeight=%s, stableWeight=%s",
                    info.phase(), info.canaryWeight(), info.stableWeight());
            return info;

        } catch (Exception e) {
            Log.error("Error fetching rollout status", e);
            return new RolloutInfo(
                    rolloutName,
                    "Error",
                    null,
                    null,
                    0,
                    0,
                    "Error fetching rollout: " + e.getMessage(),
                    null,
                    null,
                    null
            );
        }
    }

    /**
     * Resumes a rollout held by the pause gate by delegating the promote to
     * the kubernetes-agent, which talks to the Argo Rollouts API.
     */
    @POST
    @Path("/promote")
    @Produces(MediaType.APPLICATION_JSON)
    public Response promoteRollout() {
        return forwardRolloutControl("promote",
                () -> kubernetesRolloutClient.promote(rolloutNamespace, rolloutName));
    }

    /**
     * Rolls back a rollout held by the pause gate by delegating the abort to
     * the kubernetes-agent.
     */
    @POST
    @Path("/abort")
    @Produces(MediaType.APPLICATION_JSON)
    public Response abortRollout() {
        return forwardRolloutControl("abort",
                () -> kubernetesRolloutClient.abort(rolloutNamespace, rolloutName));
    }

    private Response forwardRolloutControl(String action, Supplier<Response> call) {
        try {
            Response agentResponse = call.get();
            if (agentResponse.getStatusInfo().getFamily() == Response.Status.Family.SUCCESSFUL) {
                return Response.ok(new RolloutControlResult("ok", action, null)).build();
            }
            Log.warnf("kubernetes-agent %s returned %d", action, agentResponse.getStatus());
            return Response.status(502)
                    .entity(new RolloutControlResult("error", action,
                            "agent returned " + agentResponse.getStatus()))
                    .build();
        } catch (Exception e) {
            Log.error("Could not " + action + " rollout " + rolloutName, e);
            return Response.status(502)
                    .entity(new RolloutControlResult("error", action, e.getMessage()))
                    .build();
        }
    }

    public record RolloutControlResult(String status, String action, String error) {}

    private RolloutInfo extractRolloutInfo(GenericKubernetesResource rollout) {
        Map<String, Object> status = getStatus(rollout);

        String phase = getPhase(status);
        String message = getMessage(status);
        Integer canaryWeight = canaryWeightFrom(status);
        Integer stableWeight = canaryWeight == null ? null : 100 - canaryWeight;
        Integer currentStepIndex = getCurrentStepIndex(status);
        String podHash = podHashFrom(status);

        AnalysisInfo analysisInfo = getAnalysisInfo(status);
        int stablePods = countPodsByRole("stable");
        int canaryPods = countPodsByRole("canary");

        return new RolloutInfo(
                rolloutName,
                phase,
                canaryWeight,
                stableWeight,
                stablePods,
                canaryPods,
                message,
                analysisInfo,
                currentStepIndex,
                podHash
        );
    }

    private int countPodsByRole(String roleLabel) {
        try {
            return kubernetesClient.pods()
                    .inNamespace(rolloutNamespace)
                    .withLabel("app", rolloutName)
                    .withLabel("role", roleLabel)
                    .list()
                    .getItems()
                    .size();
        } catch (Exception e) {
            Log.debugf("Could not count %s pods: %s", roleLabel, e.getMessage());
            return 0;
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> getStatus(GenericKubernetesResource resource) {
        Object status = resource.getAdditionalProperties().get("status");
        return status instanceof Map ? (Map<String, Object>) status : Map.of();
    }

    private static String getPhase(Map<String, Object> status) {
        Object phase = status.get("phase");
        return phase != null ? phase.toString() : "Unknown";
    }

    private String getMessage(Map<String, Object> status) {
        Object message = status.get("message");
        return message != null ? message.toString() : "";
    }

    private Integer getCurrentStepIndex(Map<String, Object> status) {
        return getInteger(status, "currentStepIndex");
    }

    /**
     * The current pod-template hash from the live status, or {@code null}
     * when the controller has not published one. The dashboard keys its feed
     * reset on this: the hash changes exactly when a new rollout update
     * starts and stays constant through pauses and weight changes. (The
     * status carries no numeric revision — that number exists only in the
     * message text.)
     */
    static String podHashFrom(Map<String, Object> status) {
        Object value = status.get("currentPodHash");
        return value instanceof String hash && !hash.isBlank() ? hash : null;
    }

    private static Integer getInteger(Map<String, Object> status, String key) {
        Object value = status.get(key);
        return value instanceof Number number ? Integer.valueOf(number.intValue()) : null;
    }

    /**
     * Canary traffic weight reported by the live rollout status, or {@code null}
     * when the Argo Rollouts controller has not published one. No percentage is
     * invented from the step index: callers surface the step index instead.
     */
    static Integer canaryWeightFrom(Map<String, Object> status) {
        String phase = getPhase(status);

        // A degraded or aborted rollout has rolled back: the canary serves no traffic.
        if ("Degraded".equals(phase) || "Aborted".equals(phase)) {
            return 0;
        }

        // A healthy, fully promoted rollout has no canary traffic left.
        Object stableRS = status.get("stableRS");
        Object canaryRS = status.get("canaryRS");
        if ("Healthy".equals(phase) && stableRS != null && canaryRS != null && stableRS.equals(canaryRS)) {
            return 0;
        }

        // Live weight from canary.weights.canary.weight
        if (status.get("canary") instanceof Map<?, ?> canaryMap
                && canaryMap.get("weights") instanceof Map<?, ?> weightsMap) {
            Object canary = weightsMap.get("canary");
            if (canary instanceof Map<?, ?> canaryWeightMap) {
                if (canaryWeightMap.get("weight") instanceof Number weight) {
                    return weight.intValue();
                }
            } else if (canary instanceof Number weight) {
                // Some configurations report the canary weight as a direct number
                return weight.intValue();
            }
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    private AnalysisInfo getAnalysisInfo(Map<String, Object> status) {
        try {
            // List all AnalysisRuns for this rollout using label selector
            var analysisRuns = kubernetesClient
                    .genericKubernetesResources(ANALYSIS_RUN_CONTEXT)
                    .inNamespace(rolloutNamespace)
                    .withLabel("app", rolloutName)
                    .list()
                    .getItems();
            
            if (analysisRuns.isEmpty()) {
                Log.debugf("No AnalysisRuns found for rollout %s", rolloutName);
                return AnalysisInfo.notStarted();
            }
            
            // Find the most recent AnalysisRun
            GenericKubernetesResource latestAnalysisRun = null;
            String latestCreationTime = null;
            
            for (GenericKubernetesResource ar : analysisRuns) {
                Map<String, Object> metadata = (Map<String, Object>) ar.getAdditionalProperties().get("metadata");
                if (metadata != null) {
                    String creationTimestamp = (String) metadata.get("creationTimestamp");
                    if (latestCreationTime == null || (creationTimestamp != null && creationTimestamp.compareTo(latestCreationTime) > 0)) {
                        latestCreationTime = creationTimestamp;
                        latestAnalysisRun = ar;
                    }
                }
            }
            
            if (latestAnalysisRun == null) {
                return AnalysisInfo.notStarted();
            }

            Map<String, Object> analysisStatus = getStatus(latestAnalysisRun);
            String phase = getPhase(analysisStatus);
            String message = getMessage(analysisStatus);
            
            // Determine if successful based on phase
            Boolean successful = null;
            if ("Successful".equals(phase)) {
                successful = true;
            } else if ("Failed".equals(phase) || "Error".equals(phase) || "Degraded".equals(phase)) {
                successful = false;
            }
            
            // Extract error Logs from failed metrics
            String errorLog = extractErrorLog(analysisStatus);

            // Which measurement of the recurring analysis is running (the
            // template runs two: early at ~10% weight, later at ~60%)
            int current = countMeasurements(analysisStatus);
            int total = expectedMeasurementCount(latestAnalysisRun, current);
            String lastMeasurementPhase = lastMeasurementPhase(analysisStatus);

            Map<String, Object> metadata = (Map<String, Object>) latestAnalysisRun.getAdditionalProperties().get("metadata");
            String analysisRunName = metadata != null ? (String) metadata.get("name") : "unknown";
            Log.debugf("Found AnalysisRun %s: phase=%s, message=%s, successful=%s, measurement=%d/%d",
                    analysisRunName, phase, message, successful, current, total);
            return new AnalysisInfo(phase, message, successful, errorLog, current > 0 ? current : null,
                    total > 0 ? total : null, lastMeasurementPhase);

        } catch (Exception e) {
            Log.error("Error fetching analysis info", e);
            return new AnalysisInfo("Error", "Error fetching analysis: " + e.getMessage(), null, null, null, null, null);
        }
    }


    /** Number of measurements recorded so far in the latest AnalysisRun. */
    @SuppressWarnings("unchecked")
    private int countMeasurements(Map<String, Object> analysisStatus) {
        try {
            Object metricResults = analysisStatus.get("metricResults");
            if (!(metricResults instanceof List<?> results) || results.isEmpty()) {
                return 0;
            }
            Object measurements = ((Map<String, Object>) results.get(0)).get("measurements");
            return measurements instanceof List<?> list ? list.size() : 0;
        } catch (Exception e) {
            return 0;
        }
    }

    /** Phase of the most recent recorded measurement (Running/Succeeded/Failed). */
    @SuppressWarnings("unchecked")
    private String lastMeasurementPhase(Map<String, Object> analysisStatus) {
        try {
            Object metricResults = analysisStatus.get("metricResults");
            if (!(metricResults instanceof List<?> results) || results.isEmpty()) {
                return null;
            }
            Object measurements = ((Map<String, Object>) results.get(0)).get("measurements");
            if (!(measurements instanceof List<?> list) || list.isEmpty()) {
                return null;
            }
            Object phase = ((Map<String, Object>) list.get(list.size() - 1)).get("phase");
            return phase != null ? phase.toString() : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** The configured measurement count from the AnalysisRun spec (count: 2). */
    @SuppressWarnings("unchecked")
    private int expectedMeasurementCount(GenericKubernetesResource analysisRun, int observed) {
        try {
            Map<String, Object> spec = (Map<String, Object>) analysisRun.getAdditionalProperties().get("spec");
            if (spec == null) {
                return observed;
            }
            Object metrics = spec.get("metrics");
            if (!(metrics instanceof List<?> list) || list.isEmpty()) {
                return observed;
            }
            Object count = ((Map<String, Object>) list.get(0)).get("count");
            return count instanceof Number n ? n.intValue() : observed;
        } catch (Exception e) {
            return observed;
        }
    }

    @SuppressWarnings("unchecked")
    private String extractErrorLog(Map<String, Object> analysisStatus) {
        try {
            Object metricResultsObj = analysisStatus.get("metricResults");
            if (!(metricResultsObj instanceof List)) {
                return null;
            }
            
            List<Map<String, Object>> metricResults = (List<Map<String, Object>>) metricResultsObj;
            StringBuilder errorLog = new StringBuilder();
            
            for (Map<String, Object> metricResult : metricResults) {
                String phase = metricResult.get("phase") != null ? metricResult.get("phase").toString() : "";
                
                if ("Failed".equals(phase) || "Error".equals(phase)) {
                    String metricName = metricResult.get("name") != null ? metricResult.get("name").toString() : "unknown";
                    String metricMessage = metricResult.get("message") != null ? metricResult.get("message").toString() : "";
                    
                    if (errorLog.length() > 0) {
                        errorLog.append("\n\n");
                    }
                    
                    errorLog.append("Metric: ").append(metricName).append("\n");
                    errorLog.append("Status: ").append(phase).append("\n");
                    
                    if (!metricMessage.isEmpty()) {
                        errorLog.append("Message: ").append(metricMessage).append("\n");
                    }
                    
                    // Extract measurements if available
                    Object measurementsObj = metricResult.get("measurements");
                    if (measurementsObj instanceof List) {
                        List<Map<String, Object>> measurements = (List<Map<String, Object>>) measurementsObj;
                        if (!measurements.isEmpty()) {
                            errorLog.append("Measurements:\n");
                            for (Map<String, Object> measurement : measurements) {
                                String value = measurement.get("value") != null ? measurement.get("value").toString() : "N/A";
                                String measurementPhase = measurement.get("phase") != null ? measurement.get("phase").toString() : "";
                                String measurementMessage = measurement.get("message") != null ? measurement.get("message").toString() : "";
                                
                                errorLog.append("  - Value: ").append(value);
                                if (!measurementPhase.isEmpty()) {
                                    errorLog.append(", Phase: ").append(measurementPhase);
                                }
                                if (!measurementMessage.isEmpty()) {
                                    errorLog.append(", Message: ").append(measurementMessage);
                                }
                                errorLog.append("\n");
                            }
                        }
                    }
                }
            }
            
            return errorLog.length() > 0 ? errorLog.toString() : null;
        } catch (Exception e) {
            Log.error("Could not extract error Log from analysis status", e);
            return null;
        }
    }
}
