package dev.kevindubois.demo;

import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.QuarkusTestProfile;
import io.quarkus.test.junit.TestProfile;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.not;

@QuarkusTest
@TestProfile(SingleStepVariantTest.SingleStepProfile.class)
class SingleStepVariantTest {

    public static class SingleStepProfile implements QuarkusTestProfile {
        @Override
        public Map<String, String> getConfigOverrides() {
            return Map.of(
                    "app.variant", "single-step",
                    "load.generator.enabled", "false"
            );
        }
    }

    @Test
    void singleStepVariantRendersOneClickFlowAndTagsPrometheusCounters() {
        given()
                .when().get("/")
                .then()
                .statusCode(200)
                .body(containsString("Instant Activation"))
                .body(containsString("Activate Free Trial Instantly"))
                .body(not(containsString("2. Confirm Pass")));

        String sessionId = given()
                .contentType("application/json")
                .body(Map.of("email", "experiment-user@example.com", "plan", "developer-trial"))
                .when().post("/api/signup/start")
                .then()
                .statusCode(200)
                .body("variant", equalTo("single-step"))
                .extract().path("sessionId");

        given()
                .contentType("application/json")
                .body(Map.of("sessionId", sessionId, "email", "experiment-user@example.com", "plan", "developer-trial"))
                .when().post("/api/signup/complete")
                .then()
                .statusCode(200)
                .body("variant", equalTo("single-step"))
                .body("confirmed", equalTo(true));

        given()
                .when().get("/q/metrics")
                .then()
                .statusCode(200)
                .body(containsString("variant=\"single-step\""));
    }
}
