package de.servicehealth.epa4all.server.popp;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import lombok.extern.slf4j.Slf4j;
import org.jose4j.jwk.JsonWebKey;
import org.jose4j.jwk.JsonWebKeySet;
import org.jose4j.jwt.JwtClaims;
import org.jose4j.jwt.consumer.JwtConsumerBuilder;
import org.jose4j.keys.resolvers.JwksVerificationKeyResolver;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.jose4j.jwa.AlgorithmConstraints.ConstraintType.PERMIT;
import static org.jose4j.jws.AlgorithmIdentifiers.ECDSA_USING_P256_CURVE_AND_SHA256;

/**
 * Loads the keys that the PoPP service signs its tokens with (gemSpec_PoPP_Service, A_26449-01 and A_26534):
 * the entity statement contains the key that signs the JWK set, the JWK set contains the token keys.
 */
@Slf4j
@ApplicationScoped
public class PoppKeyProvider {

    static final Duration REFRESH_INTERVAL = Duration.ofHours(1);
    static final Duration MAX_AGE = Duration.ofHours(24);
    static final Duration RETRY_INTERVAL = Duration.ofMinutes(1);

    private static final Duration HTTP_TIMEOUT = Duration.ofSeconds(10);
    private static final String ENTITY_STATEMENT_PATH = "/.well-known/openid-federation";

    private final PoppConfig poppConfig;
    private final Clock clock;
    private final HttpClient httpClient;

    private List<JsonWebKey> keys;
    private Instant loadedAt = Instant.MIN;
    private Instant lastAttemptAt = Instant.MIN;

    @Inject
    public PoppKeyProvider(PoppConfig poppConfig) {
        this(poppConfig, Clock.systemUTC());
    }

    PoppKeyProvider(PoppConfig poppConfig, Clock clock) {
        this.poppConfig = poppConfig;
        this.clock = clock;
        httpClient = HttpClient.newBuilder()
            .connectTimeout(HTTP_TIMEOUT)
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();
    }

    /**
     * @throws IllegalStateException if there are no keys that are recent enough
     */
    public synchronized List<JsonWebKey> getKeys() {
        Instant now = clock.instant();
        if (now.isAfter(plus(loadedAt, REFRESH_INTERVAL)) && now.isAfter(plus(lastAttemptAt, RETRY_INTERVAL))) {
            lastAttemptAt = now;
            try {
                keys = load();
                loadedAt = now;
            } catch (Exception e) {
                if (e instanceof InterruptedException) {
                    Thread.currentThread().interrupt();
                }
                log.warn("Keys of the PoPP service {} could not be loaded", poppConfig.getPoppServiceUrl(), e);
            }
        }
        if (keys == null || now.isAfter(plus(loadedAt, MAX_AGE))) {
            throw new IllegalStateException("Keys of the PoPP service are not available");
        }
        return keys;
    }

    private static Instant plus(Instant instant, Duration duration) {
        return instant.equals(Instant.MIN) ? instant : instant.plus(duration);
    }

    private List<JsonWebKey> load() throws Exception {
        String issuer = poppConfig.getPoppServiceUrl();

        String entityStatement = get(issuer + ENTITY_STATEMENT_PATH, "application/entity-statement+jwt");
        // Self-signed: the trust comes from the TLS connection to the configured host
        JwtClaims unverified = new JwtConsumerBuilder()
            .setSkipSignatureVerification().setSkipAllValidators().build().processToClaims(entityStatement);
        List<JsonWebKey> entityKeys = parseKeys(unverified.getClaimValue("jwks", Map.class));
        JwtClaims statement = verify(entityStatement, entityKeys, issuer, "entity-statement+jwt");

        String signedJwks = get(getSignedJwksUri(statement), "application/jwk-set+jwt");
        JwtClaims jwks = verify(signedJwks, entityKeys, issuer, "jwk-set+jwt");
        List<JsonWebKey> tokenKeys = parseKeys(jwks.getClaimsMap());
        if (tokenKeys.isEmpty()) {
            throw new IllegalStateException("JWK set of the PoPP service is empty");
        }
        return tokenKeys;
    }

    private JwtClaims verify(String jwt, List<JsonWebKey> entityKeys, String issuer, String type) throws Exception {
        return new JwtConsumerBuilder()
            .setJwsAlgorithmConstraints(PERMIT, ECDSA_USING_P256_CURVE_AND_SHA256)
            .setVerificationKeyResolver(new JwksVerificationKeyResolver(entityKeys))
            .setExpectedType(true, type)
            .setExpectedIssuer(true, issuer)
            .setExpectedSubject(issuer)
            .setRequireExpirationTime()
            .setAllowedClockSkewInSeconds(60)
            .setSkipDefaultAudienceValidation()
            .build()
            .processToClaims(jwt);
    }

    @SuppressWarnings("unchecked")
    private static List<JsonWebKey> parseKeys(Map<String, Object> jwks) throws Exception {
        if (jwks == null || !(jwks.get("keys") instanceof List<?> list)) {
            throw new IllegalStateException("JWK set is missing");
        }
        JsonWebKeySet keySet = new JsonWebKeySet();
        for (Object key : list) {
            keySet.addJsonWebKey(JsonWebKey.Factory.newJwk((Map<String, Object>) key));
        }
        return List.copyOf(keySet.getJsonWebKeys());
    }

    private static String getSignedJwksUri(JwtClaims statement) throws Exception {
        if (statement.getClaimValue("metadata", Map.class) instanceof Map<?, ?> metadata
            && metadata.get("oauth_resource") instanceof Map<?, ?> resource
            && resource.get("signed_jwks_uri") instanceof String uri) {
            return uri;
        }
        throw new IllegalStateException("signed_jwks_uri is missing in the entity statement");
    }

    private String get(String url, String accept) throws Exception {
        HttpResponse<String> response = httpClient.send(
            // The service answers with 406 without an Accept header
            HttpRequest.newBuilder(URI.create(url)).header("Accept", accept).timeout(HTTP_TIMEOUT).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        if (response.statusCode() != 200) {
            throw new IllegalStateException("HTTP %d from %s".formatted(response.statusCode(), url));
        }
        return response.body();
    }
}
