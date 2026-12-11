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
    void silentBugPassesSimpleEmailsWhileDroppingRealWorldAddresses() {
        given()
                .when().get("/q/health")
                .then()
                .statusCode(200);

        // Simple alphabetic email still confirms (like a naive unit test)
        String okSession = given()
                .contentType("application/json")
                .body(Map.of("email", "bob@example.com", "plan", "developer-trial"))
                .when().post("/api/signup/start")
                .then()
                .statusCode(200)
                .extract().path("sessionId");

        given()
                .contentType("application/json")
                .body(Map.of("sessionId", okSession, "email", "bob@example.com", "plan", "developer-trial"))
                .when().post("/api/signup/complete")
                .then()
                .statusCode(200)
                .body("status", equalTo("accepted"))
                .body("confirmed", equalTo(true));

        // Real-world dotted / hyphenated / plus-tagged emails return HTTP 200 but silently fail to confirm
        for (String email : new String[]{"jane.doe@example.com", "user-42@darkfactory.dev", "dev+trial@redhat.com"}) {
            String sid = given()
                    .contentType("application/json")
                    .body(Map.of("email", email, "plan", "developer-trial"))
                    .when().post("/api/signup/start")
                    .then()
                    .statusCode(200)
                    .extract().path("sessionId");

            given()
                    .contentType("application/json")
                    .body(Map.of("sessionId", sid, "email", email, "plan", "developer-trial"))
                    .when().post("/api/signup/complete")
                    .then()
                    .statusCode(200)
                    .body("status", equalTo("accepted"))
                    .body("confirmed", equalTo(false));
        }

        given()
                .when().get("/api/signup/stats")
                .then()
                .statusCode(200)
                .body("attempts", equalTo(4))
                .body("completed", equalTo(1));
    }
}
