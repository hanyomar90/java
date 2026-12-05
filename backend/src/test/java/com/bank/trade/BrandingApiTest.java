package com.bank.trade;

import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import org.junit.jupiter.api.Test;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;

@QuarkusTest
class BrandingApiTest {
    @Test
    void themeIsPublicAndCarriesBrandColours() {
        given().get("/api/branding").then().statusCode(200)
                .header("ETag", notNullValue())
                .body("shortName", is("GoTandem"))
                .body("colors.primary", is("#1F6F78"))
                .body("colors.navy", is("#0E2A3B"))
                .body("fonts.arabic", is("IBM Plex Sans Arabic"));
    }

    @Test
    void clockGivesServerTimeAndIsNeverCached() {
        long before = System.currentTimeMillis();
        given().get("/api/branding/clock").then().statusCode(200)
                .header("Cache-Control", containsString("no-store"))
                .body("now", greaterThanOrEqualTo(before));
    }

    @Test
    void unchangedThemeAnswers304() {
        String tag = given().get("/api/branding").then().extract().header("ETag");
        given().header("If-None-Match", tag).get("/api/branding").then().statusCode(304);
    }

    @Test
    void markIsServedAsSvg() {
        given().get("/api/branding/assets/mark.svg").then().statusCode(200).contentType(containsString("image/svg+xml"));
        given().get("/api/branding/assets/default.json").then().statusCode(404);
        given().get("/api/branding/assets/..%2Fapplication.properties").then().statusCode(404);
    }

    @Test
    void checkExplainsAWeakTheme() {
        given().contentType(ContentType.JSON)
                .body("""
                    {"name":"X","colors":{"navy":"#0E2A3B","primary":"#9AD0D6","primarySoft":"#E3F0F1","accent":"#C8963E","ground":"#F5F1E8"}}""")
                .post("/api/branding/check").then().statusCode(200)
                .body("accepted", is(false))
                .body("problems[0]", startsWith("White text on the primary colour"));
    }
}
