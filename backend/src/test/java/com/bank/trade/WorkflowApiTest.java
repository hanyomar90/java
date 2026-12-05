package com.bank.trade;

import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import org.junit.jupiter.api.Test;
import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;

@QuarkusTest
class WorkflowApiTest {

    static String login(String user) {
        return given().contentType(ContentType.JSON).body(Map.of("username", user, "password", "demo"))
                .post("/api/auth/login").then().statusCode(200).extract().path("token");
    }

    static long create(String token, String body) {
        return ((Number) given().auth().oauth2(token).contentType(ContentType.JSON).body(body)
                .post("/api/requests").then().statusCode(200).extract().path("id")).longValue();
    }

    static io.restassured.response.ValidatableResponse act(String token, long id, String action, String comment) {
        return given().auth().oauth2(token).contentType(ContentType.JSON)
                .body(comment == null ? Map.of("action", action) : Map.of("action", action, "comment", comment))
                .post("/api/requests/" + id + "/actions").then();
    }

    static final String PAPSS_TRANSFER = """
        {"product":"OUTWARD_TRANSFER","debitAccount":"0010012345001","counterpartyName":"Lagos Agro Ltd","counterpartyAccount":"0123",
         "counterpartyBankBic":"ECOCNGLA","amount":1000000,"currency":"NGN","details":{"purposeCode":"GDDS"}}""";

    @Test
    void wrongPasswordIsRefused() {
        given().contentType(ContentType.JSON).body(Map.of("username", "bm1", "password", "nope"))
                .post("/api/auth/login").then().statusCode(401).body("message", containsString("not correct"));
    }

    @Test
    void apiNeedsAToken() {
        given().get("/api/dashboard").then().statusCode(401);
    }

    @Test
    void papssRouteAndFourEyesAreEnforcedByTheService() {
        String bm = login("bm1"), bc = login("bc1"), ops2 = login("ops2"), oc = login("oc1");
        long id = create(bm, PAPSS_TRANSFER);
        given().auth().oauth2(bm).get("/api/requests/" + id).then().body("request.route", is("PAPSS"));
        act(bm, id, "SUBMIT", null).statusCode(200).body("status", is("PENDING_BRANCH_CHECKER"));
        act(bm, id, "APPROVE", null).statusCode(403);
        act(bc, id, "APPROVE", null).statusCode(200).body("status", is("PENDING_OPS_MAKER"));
        act(ops2, id, "APPROVE", null).statusCode(200).body("status", is("PENDING_OPS_CHECKER"));
        act(ops2, id, "APPROVE", null).statusCode(403).body("message", containsString("four-eyes"));
        act(oc, id, "APPROVE", null).statusCode(200).body("status", is("SUBMITTED"));
        given().auth().oauth2(oc).get("/api/requests/" + id).then()
                .body("fields.fxSource", is("PAPSS_FIRM_QUOTE"))
                .body("messages[0].messageType", is("pacs.008"));
    }

    @Test
    void otherBranchCannotSeeTheRequest() {
        long id = create(login("bm1"), PAPSS_TRANSFER);
        given().auth().oauth2(login("bm2")).get("/api/requests/" + id).then().statusCode(404);
    }

    @Test
    void lcGoesBySwiftMt700() {
        String bm = login("bm1");
        long id = create(bm, """
            {"product":"LC","debitAccount":"0010012345002","counterpartyName":"Hamburg Machinery","counterpartyBankBic":"DEUTDEFF",
             "amount":100000,"currency":"USD","details":{"expiryDate":"2099-01-31","goodsDescription":"Machine","documentsRequired":"Invoice","marginPct":"10"}}""");
        given().auth().oauth2(bm).get("/api/requests/" + id).then().body("request.route", is("SWIFT")).body("request.messageType", is("MT700"));
    }

    @Test
    void returnNeedsAComment() {
        String bm = login("bm1"), bc = login("bc1");
        long id = create(bm, PAPSS_TRANSFER);
        act(bm, id, "SUBMIT", null).statusCode(200);
        act(bc, id, "RETURN", null).statusCode(400);
        act(bc, id, "RETURN", "Missing invoice").statusCode(200).body("status", is("RETURNED"));
    }

    @Test
    void screeningHitAndDisallowedBankAreBlocked() {
        String bm = login("bm1");
        long hit = create(bm, PAPSS_TRANSFER.replace("Lagos Agro Ltd", "Sanction Test Co"));
        act(bm, hit, "SUBMIT", null).statusCode(200).body("status", is("BLOCKED"));
        long bank = create(bm, PAPSS_TRANSFER.replace("ECOCNGLA", "XBLKXXXX"));
        act(bm, bank, "SUBMIT", null).statusCode(200).body("status", is("BLOCKED"));
    }

    @Test
    void missingFieldsAreListedInPlainLanguage() {
        String bm = login("bm1");
        long id = create(bm, """
            {"product":"IDC","debitAccount":"0010067890001","counterpartyName":"Drawer","counterpartyBankBic":"KCBLKENX","amount":10,"currency":"KES","details":{"terms":"DA"}}""");
        act(bm, id, "SUBMIT", null).statusCode(400)
                .body("message", allOf(containsString("maturity date"), containsString("collection reference")));
    }

    @Test
    void feeChangeNeedsADifferentChecker() {
        String fm = login("fm1"), fc = login("fc1");
        int feeId = given().auth().oauth2(fm).contentType(ContentType.JSON)
                .body(Map.of("product", "LG", "route", "SWIFT", "feeCurrency", "EGP", "fixedAmount", 350, "percentage", 0.001,
                        "minAmount", 800, "maxAmount", 20000, "changeReason", "Test"))
                .post("/api/fees/proposals").then().statusCode(200).body("status", is("PENDING_APPROVAL")).extract().path("id");
        given().auth().oauth2(fm).contentType(ContentType.JSON).body("{}").post("/api/fees/" + feeId + "/approve").then().statusCode(403);
        given().auth().oauth2(fc).contentType(ContentType.JSON).body("{}").post("/api/fees/" + feeId + "/approve").then().statusCode(200).body("status", is("ACTIVE"));
    }
}
