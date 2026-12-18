package de.servicehealth.epa4all.integration.bc.wiremock;

import de.servicehealth.epa4all.common.profile.WireMockProfile;
import de.servicehealth.epa4all.integration.base.AbstractWiremockTest;
import de.servicehealth.epa4all.server.popp.PoppConfig;
import de.servicehealth.epa4all.server.popp.PoppKeyProvider;
import de.servicehealth.epa4all.server.popp.PoppTestService;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;
import io.restassured.specification.RequestSpecification;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static de.servicehealth.epa4all.server.popp.PoppTestService.TOKEN_TYPE;
import static de.servicehealth.epa4all.server.popp.PoppTestService.newKey;
import static de.servicehealth.epa4all.server.popp.PoppTestService.sign;
import static de.servicehealth.vau.VauClient.KVNR;
import static de.servicehealth.vau.VauClient.X_INSURANT_ID;
import static de.servicehealth.vau.VauClient.X_SUBJECT;
import static io.restassured.RestAssured.given;
import static jakarta.ws.rs.core.Response.Status.NO_CONTENT;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@QuarkusTest
@TestProfile(WireMockProfile.class)
public class PoppFilterIT extends AbstractWiremockTest {

    private static final String PATIENT = "X110624006";
    private static final String OTHER_PATIENT = "X110683202";

    @Inject
    PoppConfig poppConfig;

    @Inject
    PoppKeyProvider poppKeyProvider;

    private PoppTestService service;
    private String telematikId;

    @BeforeEach
    public void enableFilter() throws Exception {
        service = new PoppTestService();
        PoppConfig config = mock(PoppConfig.class);
        when(config.isPoppAuthorizationFilterEnabled()).thenReturn(true);
        when(config.getPoppServiceUrl()).thenReturn(service.url());
        when(config.getPoppTokenMaxAgeSec()).thenReturn(3600);
        QuarkusMock.installMockForType(config, PoppConfig.class);
        QuarkusMock.installMockForType(new PoppKeyProvider(config), PoppKeyProvider.class);

        telematikId = konnektorClient.getTelematikId(defaultUserConfig, konnektorClient.getSmcbHandle(defaultUserConfig));
        epaMultiService.doStart();
        prepareInformationStubs(NO_CONTENT.getStatusCode());
    }

    @AfterEach
    public void restore() {
        service.close();
        QuarkusMock.installMockForType(poppConfig, PoppConfig.class);
        QuarkusMock.installMockForType(poppKeyProvider, PoppKeyProvider.class);
    }

    @Test
    public void validTokenIsAccepted() {
        assertEquals(204, epa(given().header("popp", service.token(PATIENT, telematikId)), PATIENT));
    }

    @Test
    public void tokenWithForeignSignatureIsRejected() {
        String token = sign(service.claims(PATIENT, telematikId), newKey(service.tokenKey.getKeyId()), TOKEN_TYPE);
        assertEquals(401, epa(given().header("popp", token), PATIENT));
    }

    @Test
    public void tokenForAnotherInstitutionIsRejected() {
        assertEquals(401, epa(given().header("popp", service.token(PATIENT, "1-other")), PATIENT));
    }

    @Test
    public void everyPatientParameterHasToMatchTheToken() {
        String token = service.token(PATIENT, telematikId);
        assertEquals(401, epa(given().header("popp", token), OTHER_PATIENT));
        assertEquals(401, epa(given().header("popp", token).queryParam(KVNR, OTHER_PATIENT), PATIENT));
        assertEquals(401, epa(given().header("popp", token).queryParam(X_SUBJECT, OTHER_PATIENT), PATIENT));
        assertEquals(401, epa(given().header("popp", token).queryParam(X_INSURANT_ID, OTHER_PATIENT), PATIENT));
        assertEquals(204, epa(given().header("popp", token).queryParam(KVNR, PATIENT), PATIENT));
    }

    @Test
    public void requestIsRejectedIfTheKeysAreNotAvailable() {
        service.available = false;
        assertEquals(401, epa(given().header("popp", service.token(PATIENT, telematikId)), PATIENT));
    }

    private int epa(RequestSpecification request, String insurantId) {
        return request.queryParam(X_INSURANT_ID, insurantId).when().get("/epa").getStatusCode();
    }
}
