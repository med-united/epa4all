package de.servicehealth.epa4all.server.rest.serviceport;

import de.gematik.ws.conn.certificateservice.v6.CryptType;
import de.gematik.ws.conn.certificateservice.v6.ReadCardCertificateResponse;
import de.gematik.ws.conn.certificateservicecommon.v2.CertRefEnum;
import de.servicehealth.epa4all.server.cetp.KonnektorClient;
import de.servicehealth.epa4all.server.rest.AbstractResource;
import jakarta.enterprise.context.RequestScoped;
import jakarta.inject.Inject;
import jakarta.validation.constraints.NotBlank;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponses;

import java.util.List;

import static de.servicehealth.vau.VauClient.X_KONNEKTOR;
import static jakarta.ws.rs.core.MediaType.APPLICATION_XML;

/**
 * CertificateService of the Konnektor, one REST path per operation:
 * CertificateService#ReadCardCertificate -> certificate/readcardcertificate.
 */
@SuppressWarnings("unused")
@RequestScoped
@Path("certificate")
public class Certificate extends AbstractResource {

    @Inject
    KonnektorClient konnektorClient;

    @APIResponses({
        @APIResponse(responseCode = "200", description = "Konnektor ReadCardCertificateResponse"),
        @APIResponse(responseCode = "500", description = "Internal server error")
    })
    @GET
    @Produces(APPLICATION_XML)
    @Path("readcardcertificate")
    @Operation(summary = "Return the certificates of a card (CertificateService#ReadCardCertificate)")
    public ReadCardCertificateResponse readCardCertificate(
        @Parameter(
            name = X_KONNEKTOR,
            description = "IP of the target Konnektor (can be skipped for single-tenancy)"
        )
        @QueryParam(X_KONNEKTOR) String konnektor,
        @Parameter(name = "cardHandle", description = "CardHandle from event/cards", required = true)
        @NotBlank @QueryParam("cardHandle") String cardHandle,
        @Parameter(name = "certRef", description = "C.AUT, C.ENC, C.SIG or C.QES, repeatable", example = "C.AUT")
        @QueryParam("certRef") List<String> certRefs,
        @Parameter(name = "crypt", description = "ECC (default) or RSA", example = "ECC")
        @QueryParam("crypt") String crypt
    ) throws Exception {
        List<CertRefEnum> refs = certRefs == null || certRefs.isEmpty()
            ? List.of(CertRefEnum.C_AUT)
            : certRefs.stream().map(CertRefEnum::fromValue).toList();
        CryptType cryptType = crypt == null || crypt.isBlank() ? CryptType.ECC : CryptType.fromValue(crypt);
        return konnektorClient.readCardCertificate(userRuntimeConfig, cardHandle, refs, cryptType);
    }
}
