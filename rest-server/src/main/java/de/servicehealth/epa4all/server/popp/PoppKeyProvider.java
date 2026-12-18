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
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executor;
import java.util.concurrent.locks.ReentrantLock;
import java.util.stream.Stream;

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

    private record KeySet(List<JsonWebKey> keys, Instant loadedAt, Instant validUntil) {
    }

    private final PoppConfig poppConfig;
    private final Clock clock;
    private final Executor refreshExecutor;
    private final HttpClient httpClient;
    private final ReentrantLock loadLock = new ReentrantLock();

    private volatile KeySet keySet;
    private volatile Instant nextAttemptAt = Instant.MIN;

    @Inject
    public PoppKeyProvider(PoppConfig poppConfig) {
        this(poppConfig, Clock.systemUTC(), Thread::startVirtualThread);
    }

    PoppKeyProvider(PoppConfig poppConfig, Clock clock, Executor refreshExecutor) {
        this.poppConfig = poppConfig;
        this.clock = clock;
        this.refreshExecutor = refreshExecutor;
        httpClient = HttpClient.newBuilder()
            .connectTimeout(HTTP_TIMEOUT)
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();
    }

    /**
     * Returns the cached keys as long as they may be used and refreshes them in the background.
     *
     * @throws IllegalStateException if there are no keys that may be used
     */
    public List<JsonWebKey> getKeys() {
        KeySet current = keySet;
        if (isUsable(current)) {
            if (clock.instant().isAfter(current.loadedAt().plus(REFRESH_INTERVAL)) && isAttemptDue()) {
                refreshExecutor.execute(this::reload);
            }
            return current.keys();
        }
        loadLock.lock();
        try {
            if (!isUsable(keySet)) {
                reload();
            }
            current = keySet;
        } finally {
            loadLock.unlock();
        }
        if (!isUsable(current)) {
            throw new IllegalStateException("Keys of the PoPP service are not available");
        }
        return current.keys();
    }

    /**
     * Loads the keys again, at most once per {@link #RETRY_INTERVAL}.
     *
     * @return true if the keys were loaded by this call
     */
    public boolean reload() {
        if (!loadLock.tryLock()) {
            return false;
        }
        try {
            if (!isAttemptDue()) {
                return false;
            }
            nextAttemptAt = clock.instant().plus(RETRY_INTERVAL);
            keySet = load();
            return true;
        } catch (Exception e) {
            if (e instanceof InterruptedException) {
                Thread.currentThread().interrupt();
            }
            log.warn("Keys of the PoPP service {} could not be loaded", poppConfig.getPoppServiceUrl(), e);
            return false;
        } finally {
            loadLock.unlock();
        }
    }

    private boolean isAttemptDue() {
        return !clock.instant().isBefore(nextAttemptAt);
    }

    private boolean isUsable(KeySet keySet) {
        return keySet != null && clock.instant().isBefore(keySet.validUntil());
    }

    private KeySet load() throws Exception {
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
        Instant now = clock.instant();
        Instant validUntil = Stream.of(now.plus(MAX_AGE), expiration(statement), expiration(jwks))
            .min(Comparator.naturalOrder()).get();
        return new KeySet(tokenKeys, now, validUntil);
    }

    private static Instant expiration(JwtClaims claims) throws Exception {
        return Instant.ofEpochSecond(claims.getExpirationTime().getValue());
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
    private static List<JsonWebKey> parseKeys(Map<String, Object> jwks) {
        if (jwks == null || !(jwks.get("keys") instanceof List<?> list)) {
            throw new IllegalStateException("JWK set is missing");
        }
        JsonWebKeySet keySet = new JsonWebKeySet();
        for (Object key : list) {
            try {
                keySet.addJsonWebKey(JsonWebKey.Factory.newJwk((Map<String, Object>) key));
            } catch (Exception e) {
                log.warn("Key of the PoPP service is skipped: {}", e.getMessage());
            }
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
