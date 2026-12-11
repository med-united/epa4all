package de.servicehealth.epa4all.integration.bc.wiremock;

import de.servicehealth.epa4all.common.profile.WireMockProfile;
import de.servicehealth.epa4all.integration.base.AbstractWiremockTest;
import de.servicehealth.epa4all.integration.bc.wiremock.setup.CallInfo;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;
import org.apache.commons.lang3.tuple.Pair;
import org.junit.jupiter.api.Test;

import java.util.List;

import static io.restassured.RestAssured.given;
import static java.nio.charset.StandardCharsets.UTF_8;
import static org.hamcrest.Matchers.containsString;

/**
 * /mhd/* is forwarded 1:1 over VAU to the MHD FHIR API of the ePA document service
 * (mhd-service.api.url, gemSpec ePA MHD IG 1.1.2). The VAU mock only answers the exact inner request path,
 * so these tests also check that the query reaches the ePA percent-encoded (spaces in _content, "|" in
 * patient.identifier) and without the epa4all parameters.
 */
@QuarkusTest
@TestProfile(WireMockProfile.class)
public class MhdIT extends AbstractWiremockTest {

    private static final String KVNR = "X110485291";
    private static final String MHD = "/epa/mhd/api/v1/fhir";
    private static final String PATIENT = "patient.identifier=http%3A%2F%2Ffhir.de%2Fsid%2Fgkv%2Fkvid-10%7C" + KVNR;

    private static final String BUNDLE = """
        {"resourceType":"Bundle","type":"searchset","total":1,"entry":[{"fullUrl":"http://epa4all/epa/mhd/api/v1/fhir/DocumentReference/0b7d33fa-95e1-4f04-b638-f8088849aacd",
        "resource":{"resourceType":"DocumentReference","id":"0b7d33fa-95e1-4f04-b638-f8088849aacd","status":"current",
        "masterIdentifier":{"value":"2.25123456789012345678901.1111111111111111111"}},
        "search":{"mode":"match","score":6.35,"extension":[{"url":"https://profiles.ihe.net/ITI/MHD/StructureDefinition/ihe-full-text-search-match-snippet",
        "extension":[{"url":"snippet","valueString":"<mark>Insulin</mark> oder <mark>Insulin</mark>-Analoga"}]}]}}]}
        """;

    private static final String BAD_SYNTAX = """
        {"resourceType":"OperationOutcome","issue":[{"severity":"error","code":"invalid","details":{"coding":[
        {"system":"http://terminology.hl7.org/CodeSystem/operation-outcome","code":"MSG_BAD_SYNTAX","display":"Bad Syntax in _content"}]},
        "diagnostics":"full-text search query is invalid: Invalid query syntax"}]}
        """;

    private void prepareStubs(List<Pair<String, CallInfo>> mhdCalls) throws Exception {
        String validToPayload = "{\"validTo\":\"2027-03-09T22:59:59\"}";
        List<Pair<String, CallInfo>> calls = new java.util.ArrayList<>(mhdCalls);
        calls.add(Pair.of("/epa/basic/api/v1/ps/entitlements", new CallInfo().withJsonPayload(validToPayload.getBytes(UTF_8))));
        initStubs(204, calls, MEDICATION_PERMIT_MAP);
    }

    @Test
    void fullTextSearchIsForwardedEncoded() throws Exception {
        String query = PATIENT + "&status=current&_content=Diabetes%20AND%20Insulin&_count=10&_total=accurate";
        prepareStubs(List.of(Pair.of(
            MHD + "/DocumentReference?" + query,
            new CallInfo().withPayload(BUNDLE.getBytes(UTF_8), "application/fhir+json")
        )));

        given()
            .urlEncodingEnabled(false)
            .when()
            .get("/mhd/DocumentReference?" + query + "&x-insurantid=" + KVNR + "&x-konnektor=localhost")
            .then()
            .statusCode(200)
            .contentType(containsString("application/fhir+json"))
            .body(containsString("\"total\":1"))
            .body(containsString("<mark>Insulin</mark>"));
    }

    @Test
    void operationOutcomeOfTheEpaIsPassedThrough() throws Exception {
        String query = PATIENT + "&status=current&_content=Diabetes%20Insulin";
        prepareStubs(List.of(Pair.of(
            MHD + "/DocumentReference?" + query,
            new CallInfo().withPayload(BAD_SYNTAX.getBytes(UTF_8), "application/fhir+json").withInnerStatus(400)
        )));

        given()
            .urlEncodingEnabled(false)
            .when()
            .get("/mhd/DocumentReference?" + query + "&x-insurantid=" + KVNR)
            .then()
            .statusCode(400)
            .body(containsString("MSG_BAD_SYNTAX"));
    }

    @Test
    void searchViaPostIsForwarded() throws Exception {
        prepareStubs(List.of(Pair.of(
            MHD + "/DocumentReference/_search",
            new CallInfo().withPayload(BUNDLE.getBytes(UTF_8), "application/fhir+json")
        )));

        given()
            .contentType("application/x-www-form-urlencoded")
            .body(PATIENT + "&status=current&_content=Insulin")
            .when()
            .post("/mhd/DocumentReference/_search?x-insurantid=" + KVNR)
            .then()
            .statusCode(200)
            .body(containsString("DocumentReference"));
    }

    @Test
    void insurantIdIsRequired() {
        given()
            .when()
            .get("/mhd/DocumentReference?status=current")
            .then()
            .statusCode(400);
    }
}
