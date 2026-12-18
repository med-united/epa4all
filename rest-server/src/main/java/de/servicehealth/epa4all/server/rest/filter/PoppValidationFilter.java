package de.servicehealth.epa4all.server.rest.filter;

import de.servicehealth.epa4all.server.cdi.TelematikIdLiteral;
import de.servicehealth.epa4all.server.popp.PoppConfig;
import de.servicehealth.epa4all.server.popp.PoppTokenVerifier;
import de.servicehealth.feature.EpaFeatureConfig;
import io.quarkus.runtime.StartupEvent;
import io.quarkus.security.AuthenticationFailedException;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.enterprise.inject.spi.CDI;
import jakarta.inject.Inject;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerRequestFilter;
import jakarta.ws.rs.core.MultivaluedMap;
import jakarta.ws.rs.ext.Provider;
import lombok.extern.slf4j.Slf4j;
import org.jose4j.jwt.JwtClaims;
import org.jose4j.jwt.consumer.ErrorCodes;
import org.jose4j.jwt.consumer.InvalidJwtException;
import org.jose4j.lang.UnresolvableKeyException;

import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import static de.servicehealth.epa4all.server.popp.PoppTokenVerifier.ACTOR_ID;
import static de.servicehealth.epa4all.server.popp.PoppTokenVerifier.PATIENT_ID;
import static de.servicehealth.vau.VauClient.KVNR;
import static de.servicehealth.vau.VauClient.X_INSURANT_ID;
import static de.servicehealth.vau.VauClient.X_SUBJECT;

@Slf4j
@Provider
@ApplicationScoped
public class PoppValidationFilter implements ContainerRequestFilter {

    private static final Map<Integer, String> REASONS = Map.of(
        ErrorCodes.SIGNATURE_INVALID, "invalid signature",
        ErrorCodes.SIGNATURE_MISSING, "missing signature",
        ErrorCodes.ISSUER_INVALID, "issued by another PoPP service",
        ErrorCodes.ISSUER_MISSING, "missing issuer",
        ErrorCodes.ISSUED_AT_INVALID_PAST, "too old",
        ErrorCodes.ISSUED_AT_INVALID_FUTURE, "issued in the future",
        ErrorCodes.TYPE_INVALID, "not a PoPP token",
        ErrorCodes.TYPE_MISSING, "not a PoPP token"
    );

    @Inject
    PoppConfig poppConfig;

    @Inject
    PoppTokenVerifier poppTokenVerifier;

    @Inject
    EpaFeatureConfig featureConfig;

    void onStart(@Observes StartupEvent ev) {
        if (!poppConfig.isPoppAuthorizationFilterEnabled() && !featureConfig.isMutualTlsEnabled()) {
            log.warn("Neither mutual TLS nor the PoPP filter is enabled: the REST interface does not authenticate "
                + "its clients. Make sure that only trusted systems can reach the HTTP port, see BEST-PRACTICE-SECURITY-CONFIG.md");
        }
    }

    @Override
    public void filter(ContainerRequestContext requestContext) {
        if (!poppConfig.isPoppAuthorizationFilterEnabled()) {
            return;
        }
        // An endpoint may use any of these parameters, so all of them have to match the token
        MultivaluedMap<String, String> parameters = requestContext.getUriInfo().getQueryParameters();
        List<String> insurantIds = Stream.of(X_INSURANT_ID, KVNR, X_SUBJECT)
            .flatMap(name -> parameters.getOrDefault(name, List.of()).stream())
            .toList();
        if (insurantIds.isEmpty()) {
            return;
        }
        String poppToken = extractPoppToken(requestContext);
        if (poppToken == null) {
            throw new AuthenticationFailedException("PoPP token header not present");
        }
        JwtClaims claims = verify(poppToken);
        String patientId = claims.getClaimValueAsString(PATIENT_ID);
        if (patientId == null || !insurantIds.stream().allMatch(patientId::equalsIgnoreCase)) {
            log.error("PoPP token rejected: issued for another patient");
            throw new AuthenticationFailedException("Unauthorized");
        }
        // A Konnektor error is not an authentication error, so it is passed on
        String telematikId = CDI.current().select(String.class, new TelematikIdLiteral()).get();
        if (telematikId == null || !telematikId.equals(claims.getClaimValueAsString(ACTOR_ID))) {
            log.error("PoPP token rejected: issued for another institution");
            throw new AuthenticationFailedException("Unauthorized");
        }
    }

    private JwtClaims verify(String poppToken) {
        try {
            return poppTokenVerifier.verify(poppToken);
        } catch (InvalidJwtException e) {
            // The message contains the claims of the token, so only the reason is logged
            log.error("PoPP token rejected: {}", e.getCause() instanceof UnresolvableKeyException
                ? "signed with an unknown key"
                : e.getErrorDetails().stream()
                    .map(error -> REASONS.getOrDefault(error.getErrorCode(), "error code " + error.getErrorCode()))
                    .toList());
        } catch (Exception e) {
            log.error("Error while client request popp validation", e);
        }
        throw new AuthenticationFailedException("Unauthorized");
    }

    private String extractPoppToken(ContainerRequestContext requestContext) {
        MultivaluedMap<String, String> headers = requestContext.getHeaders();
        List<String> poppValues = headers.entrySet().stream()
            .filter(e -> e.getKey().toLowerCase().contains("popp"))
            .findFirst()
            .map(Map.Entry::getValue)
            .orElse(List.of());

        return poppValues.isEmpty() ? null : poppValues.getFirst();
    }
}
