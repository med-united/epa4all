package de.servicehealth.epa4all.server.rest.serviceport;

import de.gematik.ws.conn.signatureservice.v7.GetJobNumberResponse;
import de.gematik.ws.conn.signatureservice.v7.SignDocumentResponse;
import de.servicehealth.epa4all.server.cetp.KonnektorClient;
import de.servicehealth.epa4all.server.rest.AbstractResource;
import jakarta.enterprise.context.RequestScoped;
import jakarta.inject.Inject;
import jakarta.validation.constraints.NotBlank;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponses;

import static de.servicehealth.vau.VauClient.X_KONNEKTOR;
import static jakarta.ws.rs.core.HttpHeaders.CONTENT_TYPE;
import static jakarta.ws.rs.core.MediaType.APPLICATION_XML;
import static jakarta.ws.rs.core.MediaType.WILDCARD;

/**
 * SignatureService of the Konnektor, one REST path per operation:
 * SignatureService#SignDocument -> signature/signdocument,
 * SignatureService#GetJobNumber -> signature/jobnumber.
 */
@SuppressWarnings("unused")
@RequestScoped
@Path("signature")
public class Signature extends AbstractResource {

    @Inject
    KonnektorClient konnektorClient;

    @APIResponses({
        @APIResponse(responseCode = "200", description = "Konnektor GetJobNumberResponse"),
        @APIResponse(responseCode = "500", description = "Internal server error")
    })
    @GET
    @Produces(APPLICATION_XML)
    @Path("jobnumber")
    @Operation(summary = "Get a job number for SignDocument (SignatureService#GetJobNumber)")
    public GetJobNumberResponse getJobNumber(
        @Parameter(name = X_KONNEKTOR, description = "IP of the target Konnektor (can be skipped for single-tenancy)")
        @QueryParam(X_KONNEKTOR) String konnektor
    ) throws Exception {
        return konnektorClient.getJobNumber(userRuntimeConfig);
    }

    @APIResponses({
        @APIResponse(responseCode = "200", description = "Konnektor SignDocumentResponse, the signature is in SignResponse/SignatureObject"),
        @APIResponse(responseCode = "500", description = "Internal server error")
    })
    @POST
    @Consumes(WILDCARD)
    @Produces(APPLICATION_XML)
    @Path("signdocument")
    @Operation(summary = "Sign the request body with a card, e.g. a QES with the eHBA (SignatureService#SignDocument)")
    public SignDocumentResponse signDocument(
        @Parameter(name = X_KONNEKTOR, description = "IP of the target Konnektor (can be skipped for single-tenancy)")
        @QueryParam(X_KONNEKTOR) String konnektor,
        @Parameter(name = "cardHandle", description = "CardHandle of the signing card from event/cards, e.g. the eHBA", required = true)
        @NotBlank @QueryParam("cardHandle") String cardHandle,
        @Parameter(name = "crypt", description = "ECC or RSA", example = "ECC")
        @DefaultValue("ECC") @QueryParam("crypt") String crypt,
        @Parameter(name = "tvMode", description = "NONE, UNCONFIRMED or CONFIRMED", example = "NONE")
        @DefaultValue("NONE") @QueryParam("tvMode") String tvMode,
        @Parameter(name = "jobNumber", description = "From signature/jobnumber; fetched automatically when omitted")
        @QueryParam("jobNumber") String jobNumber,
        @Parameter(name = "signatureType", description = "urn:ietf:rfc:5652 (CMS/CAdES), urn:ietf:rfc:3275 (XAdES), http://uri.etsi.org/02778/3 (PAdES)")
        @DefaultValue("urn:ietf:rfc:5652") @QueryParam("signatureType") String signatureType,
        @Parameter(name = "includeEContent", description = "CMS: embed the document into the signature (enveloping, application/pkcs7-mime)")
        @DefaultValue("true") @QueryParam("includeEContent") Boolean includeEContent,
        @Parameter(name = "shortText", description = "Text shown on the card terminal")
        @QueryParam("shortText") String shortText,
        @HeaderParam(CONTENT_TYPE) String contentType,
        byte[] document
    ) throws Exception {
        return konnektorClient.signDocument(
            userRuntimeConfig, cardHandle, crypt, tvMode, jobNumber, signatureType, includeEContent, shortText, contentType, document
        );
    }
}
