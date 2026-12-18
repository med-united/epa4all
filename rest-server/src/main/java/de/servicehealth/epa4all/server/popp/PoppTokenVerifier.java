package de.servicehealth.epa4all.server.popp;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.jose4j.jwt.JwtClaims;
import org.jose4j.jwt.consumer.InvalidJwtException;
import org.jose4j.jwt.consumer.JwtConsumerBuilder;
import org.jose4j.keys.resolvers.JwksVerificationKeyResolver;
import org.jose4j.lang.UnresolvableKeyException;

import static org.jose4j.jwa.AlgorithmConstraints.ConstraintType.PERMIT;
import static org.jose4j.jws.AlgorithmIdentifiers.ECDSA_USING_P256_CURVE_AND_SHA256;

/**
 * Verifies PoPP tokens as described in gemSpec_PoPP_Service, A_26450 and A_26452.
 */
@ApplicationScoped
public class PoppTokenVerifier {

    public static final String ACTOR_ID = "actorId";
    public static final String PATIENT_ID = "patientId";

    private static final String TOKEN_TYPE = "vnd.telematik.popp+jwt";
    private static final int CLOCK_SKEW_SEC = 60;

    private final PoppConfig poppConfig;
    private final PoppKeyProvider keyProvider;

    @Inject
    public PoppTokenVerifier(PoppConfig poppConfig, PoppKeyProvider keyProvider) {
        this.poppConfig = poppConfig;
        this.keyProvider = keyProvider;
    }

    /**
     * @return the claims of the token. The caller has to compare {@link #ACTOR_ID} and {@link #PATIENT_ID}
     * @throws Exception if the token is invalid or the keys of the PoPP service are not available
     */
    public JwtClaims verify(String poppToken) throws Exception {
        try {
            return verifyWithCachedKeys(poppToken);
        } catch (InvalidJwtException e) {
            // The service may have started to use a new key
            if (e.getCause() instanceof UnresolvableKeyException && keyProvider.reload()) {
                return verifyWithCachedKeys(poppToken);
            }
            throw e;
        }
    }

    private JwtClaims verifyWithCachedKeys(String poppToken) throws InvalidJwtException {
        return new JwtConsumerBuilder()
            .setJwsAlgorithmConstraints(PERMIT, ECDSA_USING_P256_CURVE_AND_SHA256)
            .setVerificationKeyResolver(new JwksVerificationKeyResolver(keyProvider.getKeys()))
            .setExpectedType(true, TOKEN_TYPE)
            .setExpectedIssuer(true, poppConfig.getPoppServiceUrl())
            .setRequireIssuedAt()
            .setIssuedAtRestrictions(CLOCK_SKEW_SEC, poppConfig.getPoppTokenMaxAgeSec())
            .setSkipDefaultAudienceValidation()
            .build()
            .processToClaims(poppToken);
    }
}
