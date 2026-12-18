package de.servicehealth.epa4all.server.popp;

import org.jose4j.jwk.PublicJsonWebKey;
import org.jose4j.jwt.JwtClaims;
import org.jose4j.jwt.NumericDate;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

import static de.servicehealth.epa4all.server.popp.PoppTestService.TOKEN_TYPE;
import static de.servicehealth.epa4all.server.popp.PoppTestService.newKey;
import static de.servicehealth.epa4all.server.popp.PoppTestService.sign;
import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

public class PoppTokenVerifierTest {

    private static final String KVNR = "X110683202";
    private static final String TELEMATIK_ID = "1-SMC-B-Testkarte--883110000162363";

    private PoppTestService service;
    private PoppConfig config;
    private TestClock clock;
    private final List<Runnable> refreshes = new ArrayList<>();
    private PoppTokenVerifier verifier;

    @BeforeEach
    public void before() throws Exception {
        service = new PoppTestService();
        config = new PoppConfig();
        config.poppServiceUrl = service.url();
        config.poppTokenMaxAgeSec = 3600;
        clock = new TestClock();
        verifier = new PoppTokenVerifier(config, new PoppKeyProvider(config, clock, refreshes::add));
    }

    @AfterEach
    public void after() {
        service.close();
    }

    @Test
    public void validTokenIsAccepted() throws Exception {
        JwtClaims claims = verifier.verify(service.token(KVNR, TELEMATIK_ID));
        assertEquals(KVNR, claims.getStringClaimValue(PoppTokenVerifier.PATIENT_ID));
        assertEquals(TELEMATIK_ID, claims.getStringClaimValue(PoppTokenVerifier.ACTOR_ID));
    }

    @Test
    public void tokenWithoutValidSignatureIsRejected() {
        String token = service.token(KVNR, TELEMATIK_ID);
        String unsigned = token.substring(0, token.lastIndexOf('.') + 1);
        Base64.Encoder encoder = Base64.getUrlEncoder().withoutPadding();
        assertRejected(unsigned + encoder.encodeToString(new byte[64]));
        assertRejected(unsigned + encoder.encodeToString("A".repeat(64).getBytes(UTF_8)));
        assertRejected(unsigned);

        String payload = token.split("\\.")[1];
        String none = encoder.encodeToString(("{\"typ\":\"" + TOKEN_TYPE + "\",\"alg\":\"none\"}").getBytes(UTF_8));
        assertRejected(none + "." + payload + ".");

        // own key, with an unknown and with the real key id
        JwtClaims claims = service.claims(KVNR, TELEMATIK_ID);
        assertRejected(sign(claims, newKey("attacker"), TOKEN_TYPE));
        assertRejected(sign(claims, newKey(service.tokenKey.getKeyId()), TOKEN_TYPE));
    }

    @Test
    public void changedClaimsAreRejected() {
        String[] token = service.token(KVNR, TELEMATIK_ID).split("\\.");
        String[] other = service.token("X110485291", TELEMATIK_ID).split("\\.");
        assertRejected(token[0] + "." + other[1] + "." + token[2]);
    }

    @Test
    public void tokenOfAnotherTypeOrIssuerIsRejected() {
        JwtClaims claims = service.claims(KVNR, TELEMATIK_ID);
        assertRejected(sign(claims, service.tokenKey, "jwt"));
        claims.setIssuer("https://popp.example.com");
        assertRejected(sign(claims, service.tokenKey, TOKEN_TYPE));
    }

    @Test
    public void tokenOutsideOfItsValidityIsRejected() {
        JwtClaims claims = service.claims(KVNR, TELEMATIK_ID);
        claims.setIssuedAt(NumericDate.fromSeconds(Instant.now().minusSeconds(3600 + 120).getEpochSecond()));
        assertRejected(sign(claims, service.tokenKey, TOKEN_TYPE));
        claims.setIssuedAt(NumericDate.fromSeconds(Instant.now().plusSeconds(600).getEpochSecond()));
        assertRejected(sign(claims, service.tokenKey, TOKEN_TYPE));
        claims.unsetClaim("iat");
        assertRejected(sign(claims, service.tokenKey, TOKEN_TYPE));
    }

    @Test
    public void jwkSetThatIsNotSignedByTheServiceIsRejected() {
        PublicJsonWebKey foreignKey = newKey(service.entityKey.getKeyId());
        service.jwksSigningKey = foreignKey;
        assertRejected(service.token(KVNR, TELEMATIK_ID));
    }

    @Test
    public void keysAreCachedForOneDayAtMost() throws Exception {
        service.validityMinutes = 60 * 72;
        String token = service.token(KVNR, TELEMATIK_ID);
        verifier.verify(token);
        verifier.verify(token);
        assertEquals(2, service.requests);

        // the cached keys are used while the refresh is pending
        clock.advance(PoppKeyProvider.REFRESH_INTERVAL.plusSeconds(1));
        verifier.verify(token);
        assertEquals(2, service.requests);
        runRefreshes(1);
        assertEquals(4, service.requests);

        service.available = false;
        clock.advance(PoppKeyProvider.REFRESH_INTERVAL.plusSeconds(1));
        verifier.verify(token);
        runRefreshes(1);
        assertEquals(5, service.requests);
        // no new attempt within the retry interval
        verifier.verify(token);
        runRefreshes(0);

        clock.advance(PoppKeyProvider.MAX_AGE);
        assertRejected(token);

        service.available = true;
        clock.advance(PoppKeyProvider.RETRY_INTERVAL.plusSeconds(1));
        verifier.verify(token);
    }

    @Test
    public void newKeyOfTheServiceIsLoaded() throws Exception {
        verifier.verify(service.token(KVNR, TELEMATIK_ID));
        service.tokenKey = newKey("new");
        // at most one attempt per interval
        assertRejected(service.token(KVNR, TELEMATIK_ID));
        assertEquals(2, service.requests);

        clock.advance(PoppKeyProvider.RETRY_INTERVAL);
        verifier.verify(service.token(KVNR, TELEMATIK_ID));
        assertEquals(4, service.requests);
    }

    @Test
    public void unsupportedKeyIsSkipped() throws Exception {
        service.withUnsupportedKey = true;
        verifier.verify(service.token(KVNR, TELEMATIK_ID));
    }

    @Test
    public void keysAreNotUsedAfterTheExpirationOfTheJwkSet() throws Exception {
        service.validityMinutes = 30;
        String token = service.token(KVNR, TELEMATIK_ID);
        verifier.verify(token);
        service.available = false;
        clock.advance(Duration.ofMinutes(31));
        assertRejected(token);
    }

    private void runRefreshes(int expected) {
        assertEquals(expected, refreshes.size());
        refreshes.forEach(Runnable::run);
        refreshes.clear();
    }

    private void assertRejected(String token) {
        assertThrows(Exception.class, () -> verifier.verify(token));
    }

    private static class TestClock extends Clock {

        private Instant now = Instant.now();

        void advance(Duration duration) {
            now = now.plus(duration);
        }

        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public ZoneId getZone() {
            return ZoneId.of("UTC");
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }
    }
}
