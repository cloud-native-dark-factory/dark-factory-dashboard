package dev.kevindubois.demo.model;

public record RolloutInfo(
    String name,
    String phase,
    Integer canaryWeight,
    Integer stableWeight,
    int stablePods,
    int canaryPods,
    String message,
    AnalysisInfo analysis,
    Integer currentStepIndex,
    String podHash
) {
    public static RolloutInfo notFound() {
        return new RolloutInfo(
            "N/A",
            "NotFound",
            null,
            null,
            0,
            0,
            "No active rollout found",
            null,
            null,
            null
        );
    }
}
