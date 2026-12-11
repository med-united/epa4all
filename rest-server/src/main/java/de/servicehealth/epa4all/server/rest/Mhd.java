package de.servicehealth.epa4all.server.rest;

import de.servicehealth.api.epa4all.EpaAPI;
import jakarta.enterprise.context.RequestScoped;
import jakarta.validation.constraints.NotBlank;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponses;

import java.util.Objects;

import static de.servicehealth.logging.LogContext.resultMdcEx;
import static de.servicehealth.vau.VauClient.X_INSURANT_ID;
import static de.servicehealth.vau.VauClient.X_KONNEKTOR;
import static de.servicehealth.vau.VauClient.X_SUBJECT;
import static jakarta.ws.rs.core.MediaType.WILDCARD;
import static org.eclipse.microprofile.openapi.annotations.enums.ParameterIn.PATH;

@SuppressWarnings({"DuplicatedCode", "unused"})
@RequestScoped
/**
 * Forwards {@code /mhd/*} 1:1 to the MHD FHIR API of the ePA document service
 * ({@code mhd-service.api.url}, e.g. {@code https+vau://[epa-backend]/epa/mhd/api/v1/fhir}) over VAU:
 * {@code GET /mhd/DocumentReference?patient.identifier=...&status=current&_content=Impfung&x-insurantid=...}.
 * See gemSpec ePA MHD IG 1.1.2 (Find Document References, full-text search {@code _content}) and
 * mio/mio-fulltext-search/SPEC.md.
 */
@Path("{mhdPath: mhd/.*}")
public class Mhd extends AbstractResource {

    @APIResponses({
        @APIResponse(responseCode = "200", description = "MHD request was successfully forwarded"),
        @APIResponse(responseCode = "400", description = "x-insurantid is missed"),
        @APIResponse(responseCode = "404", description = "Patient is not found in any ePA"),
        @APIResponse(responseCode = "429", description = "duplicated call"),
        @APIResponse(responseCode = "500", description = "Internal server error")
    })
    @GET
    @Consumes(WILDCARD)
    @Produces(WILDCARD)
    @Operation(summary = "Forward client's MHD FHIR GET request (DocumentReference search) to the ePA document service")
    public Response forward(
        @Parameter(
            name = "mhdPath",
            description = "ePA MHD FHIR path (doesn't work from swagger-ui)",
            in = PATH,
            allowReserved = true,
            example = "mhd/DocumentReference"
        )
        @PathParam("mhdPath") String mhdPath,
        @Context UriInfo uriInfo,
        @Context HttpHeaders httpHeaders,
        @Parameter(
            name = X_KONNEKTOR,
            description = "IP of the target Konnektor (can be skipped for single-tenancy)"
        )
        @QueryParam(X_KONNEKTOR) String konnektor,
        @Parameter(name = X_INSURANT_ID, description = "Patient KVNR", required = true)
        @NotBlank @QueryParam(X_INSURANT_ID) String xInsurantId,
        @Parameter(name = X_SUBJECT, description = "Patient KVNR (FHIR compatible)")
        @QueryParam(X_SUBJECT) String subject,
        @Parameter(name = "ui5", description = "Flag of partial updates (JSON Patch) usage, true/false")
        @QueryParam("ui5") String ui5
    ) throws Exception {
        epaMultiService.findEpaAPI(xInsurantId);
        String query = uriInfo.getRequestUri().getQuery();
        Integer hash = Objects.hash(mhdPath, query, xInsurantId);
        return deduplicatedCall(mhdPath, query, hash, () ->
            forward(true, Boolean.parseBoolean(ui5), mhdPath, uriInfo, httpHeaders, xInsurantId, subject, null)
        );
    }

    @APIResponses({
        @APIResponse(responseCode = "200", description = "MHD request was successfully forwarded"),
        @APIResponse(responseCode = "400", description = "x-insurantid is missed"),
        @APIResponse(responseCode = "404", description = "Patient is not found in any ePA"),
        @APIResponse(responseCode = "429", description = "duplicated call"),
        @APIResponse(responseCode = "500", description = "Internal server error")
    })
    @POST
    @Consumes(WILDCARD)
    @Produces(WILDCARD)
    @Operation(summary = "Forward client's MHD FHIR POST request (DocumentReference/_search) to the ePA document service")
    public Response forward(
        @Parameter(
            name = "mhdPath",
            description = "ePA MHD FHIR path (doesn't work from swagger-ui)",
            in = PATH,
            allowReserved = true,
            example = "mhd/DocumentReference/_search"
        )
        @PathParam("mhdPath") String mhdPath,
        @Context UriInfo uriInfo,
        @Context HttpHeaders httpHeaders,
        @Parameter(
            name = X_KONNEKTOR,
            description = "IP of the target Konnektor (can be skipped for single-tenancy)"
        )
        @QueryParam(X_KONNEKTOR) String konnektor,
        @Parameter(name = X_INSURANT_ID, description = "Patient KVNR", required = true)
        @NotBlank @QueryParam(X_INSURANT_ID) String xInsurantId,
        @Parameter(name = X_SUBJECT, description = "Patient KVNR (FHIR compatible)")
        @QueryParam(X_SUBJECT) String subject,
        @Parameter(name = "ui5", description = "Flag of partial updates (JSON Patch) usage, true/false")
        @QueryParam("ui5") String ui5,
        @Parameter(description = "Payload to submit to ePA", example = "_content=Impfung&patient.identifier=...")
        byte[] body
    ) throws Exception {
        epaMultiService.findEpaAPI(xInsurantId);
        String query = uriInfo.getRequestUri().getQuery();
        Integer hash = Objects.hash(mhdPath, query, xInsurantId);
        return deduplicatedCall(mhdPath, query, hash, () ->
            forward(false, Boolean.parseBoolean(ui5), mhdPath, uriInfo, httpHeaders, xInsurantId, subject, body)
        );
    }

    private Response forward(
        boolean isGet,
        boolean ui5,
        String mhdPath,
        UriInfo uriInfo,
        HttpHeaders headers,
        String xInsurantId,
        String subject,
        byte[] body
    ) throws Exception {
        // Use fhir compatible variables
        String insurantId = subject != null ? subject : xInsurantId;
        EpaContext epaContext = prepareEpaContext(insurantId);
        return resultMdcEx(epaContext.getMdcMap(), () -> {
            EpaAPI epaAPI = epaMultiService.findEpaAPI(epaContext.getInsurantId());
            // raw (still percent-encoded) query: a decoded "&", "+" or "#" in _content would change the query
            String baseQuery = uriInfo.getRequestUri().getRawQuery();
            return epaAPI.getMhdProxy().forward(
                isGet, ui5, mhdPath, baseQuery, headers, body, epaContext.getXHeaders()
            );
        });
    }
}
