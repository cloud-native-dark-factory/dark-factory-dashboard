package dev.kevindubois.demo;

import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.QuarkusTestProfile;
import io.quarkus.test.junit.TestProfile;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

@QuarkusTest
@TestProfile(SilentSignupBugScenarioTest.SilentSignupBugProfile.class)
class SilentSignupBugScenarioTest {

    public static class SilentSignupBugProfile implements QuarkusTestProfile {
        @Override
        public Map<String, String> getConfigOverrides() {
            return Map.of(
                    "enable.silent.signup.bug", "true",
                    "load.generator.enabled", "false",
                    "scenario.mode", "silent-signup"
            );
        }
    }

    @Test
    void silentBugReturnsHttp200AndHealthyProbeWhileDroppingCompletionsToZero() {
        given()
                .when().get("/q/health")
                .then()
                .statusCode(200);

        String sessionId = given()
                .contentType("application/json")
                .body(Map.of("email", "bob@example.com", "plan", "developer-trial"))
                .when().post("/api/signup/start")
                .then()
                .statusCode(200)
                .extract().path("sessionId");

        given()
                .contentType("application/json")
                .body(Map.of("sessionId", sessionId, "email", "bob@example.com", "plan", "developer-trial"))
                .when().post("/api/signup/complete")
                .then()
                .statusCode(200)
                .body("status", equalTo("accepted"))
                .body("confirmed", equalTo(false));

        given()
                .when().get("/api/signup/stats")
                .then()
                .statusCode(200)
                .body("attempts", equalTo(1))
                .body("completed", equalTo(0));
    }
}
