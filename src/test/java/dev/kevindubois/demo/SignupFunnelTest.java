package dev.kevindubois.demo;

import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.notNullValue;

@QuarkusTest
class SignupFunnelTest {

    @Test
    void storefrontAndControlRoomRenderCleanly() {
        given()
                .when().get("/")
                .then()
                .statusCode(200)
                .body(containsString("Cloud Native Dark Factory"))
                .body(containsString("/dashboard"));

        given()
                .when().get("/dashboard")
                .then()
                .statusCode(200)
                .body(containsString("Dark Factory Control Room"))
                .body(containsString("Signup Conversion Funnel"));
    }

    @Test
    void healthyFunnelRecordsAttemptsCompletedAndPrometheusMetrics() {
        String sessionId = given()
                .contentType("application/json")
                .body(Map.of("email", "alice@example.com", "plan", "developer-trial"))
                .when().post("/api/signup/start")
                .then()
                .statusCode(200)
                .body("sessionId", notNullValue())
                .body("status", equalTo("started"))
                .extract().path("sessionId");

        given()
                .contentType("application/json")
                .body(Map.of("sessionId", sessionId, "email", "alice@example.com", "plan", "developer-trial"))
                .when().post("/api/signup/complete")
                .then()
                .statusCode(200)
                .body("status", equalTo("accepted"))
                .body("confirmed", equalTo(true));

        given()
                .when().get("/api/signup/stats")
                .then()
                .statusCode(200)
                .body("attempts", greaterThanOrEqualTo(1))
                .body("completed", greaterThanOrEqualTo(1));

        given()
                .when().get("/q/metrics")
                .then()
                .statusCode(200)
                .body(containsString("signup_attempts_total"))
                .body(containsString("signup_completed_total"))
                .body(containsString("signup_step_duration_seconds"));
    }
}
