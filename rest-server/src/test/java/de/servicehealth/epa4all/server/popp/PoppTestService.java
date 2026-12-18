package de.servicehealth.epa4all.server.popp;

import com.sun.net.httpserver.HttpServer;
import org.jose4j.jwk.EcJwkGenerator;
import org.jose4j.jwk.JsonWebKey;
import org.jose4j.jwk.JsonWebKeySet;
import org.jose4j.jwk.PublicJsonWebKey;
import org.jose4j.jws.JsonWebSignature;
import org.jose4j.jwt.JwtClaims;
import org.jose4j.keys.EllipticCurves;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

import static java.nio.charset.StandardCharsets.UTF_8;

/**
 * PoPP service with its own keys. Publishes them in the same way as the real service.
 */
public class PoppTestService implements AutoCloseable {

    public static final String TOKEN_TYPE = "vnd.telematik.popp+jwt";

    public final PublicJsonWebKey entityKey = newKey("entity");
    public PublicJsonWebKey tokenKey = newKey("token");

    public PublicJsonWebKey jwksSigningKey = entityKey;
    public boolean available = true;
    public boolean withUnsupportedKey;
    public int validityMinutes = 60 * 24;
    public int requests;

    private final HttpServer server;

    public PoppTestService() throws IOException {
        server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        serve("/.well-known/openid-federation", "application/entity-statement+jwt", this::entityStatement);
        serve("/.well-known/signed-jwks", "application/jwk-set+jwt", this::signedJwks);
        server.start();
    }

    public String url() {
        return "http://localhost:" + server.getAddress().getPort();
    }

    public JwtClaims claims(String patientId, String actorId) {
        JwtClaims claims = new JwtClaims();
        claims.setIssuer(url());
        claims.setIssuedAtToNow();
        claims.setStringClaim("version", "1.0.0");
        claims.setStringClaim("proofMethod", "ehc-practitioner-trustedchannel");
        claims.setStringClaim("patientId", patientId);
        claims.setStringClaim("actorId", actorId);
        return claims;
    }

    public String token(String patientId, String actorId) {
        return sign(claims(patientId, actorId), tokenKey, TOKEN_TYPE);
    }

    public static PublicJsonWebKey newKey(String kid) {
        try {
            PublicJsonWebKey key = EcJwkGenerator.generateJwk(EllipticCurves.P256);
            key.setKeyId(kid);
            return key;
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public static String sign(JwtClaims claims, PublicJsonWebKey key, String type) {
        try {
            JsonWebSignature jws = new JsonWebSignature();
            jws.setPayload(claims.toJson());
            jws.setAlgorithmHeaderValue("ES256");
            jws.setKeyIdHeaderValue(key.getKeyId());
            jws.setHeader("typ", type);
            jws.setKey(key.getPrivateKey());
            return jws.getCompactSerialization();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private String entityStatement() {
        JwtClaims claims = statementClaims();
        claims.setClaim("jwks", Map.of("keys", publicKeys(entityKey)));
        claims.setClaim("metadata", Map.of(
            "oauth_resource", Map.of("signed_jwks_uri", url() + "/.well-known/signed-jwks")
        ));
        return sign(claims, entityKey, "entity-statement+jwt");
    }

    private String signedJwks() {
        JwtClaims claims = statementClaims();
        List<Map<String, Object>> keys = new ArrayList<>(publicKeys(tokenKey));
        if (withUnsupportedKey) {
            keys.addFirst(Map.of("kty", "NEW", "kid", "unsupported"));
        }
        claims.setClaim("keys", keys);
        return sign(claims, jwksSigningKey, "jwk-set+jwt");
    }

    private JwtClaims statementClaims() {
        JwtClaims claims = new JwtClaims();
        claims.setIssuer(url());
        claims.setSubject(url());
        claims.setIssuedAtToNow();
        claims.setExpirationTimeMinutesInTheFuture(validityMinutes);
        return claims;
    }

    private static List<Map<String, Object>> publicKeys(PublicJsonWebKey key) {
        return new JsonWebKeySet(key).getJsonWebKeys().stream()
            .map(k -> k.toParams(JsonWebKey.OutputControlLevel.PUBLIC_ONLY)).toList();
    }

    private void serve(String path, String type, Supplier<String> content) {
        server.createContext(path, exchange -> {
            requests++;
            byte[] body = content.get().getBytes(UTF_8);
            boolean accepted = type.equals(exchange.getRequestHeaders().getFirst("Accept"));
            exchange.sendResponseHeaders(!available ? 503 : accepted ? 200 : 406, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
