package de.servicehealth.api.epa4all.proxy;

import de.servicehealth.api.epa4all.EpaConfig;
import de.servicehealth.api.epa4all.jmx.EpaMXBeanRegistry;
import de.servicehealth.epa4all.cxf.client.ClientFactory;
import de.servicehealth.epa4all.cxf.model.FhirResponse;
import de.servicehealth.epa4all.cxf.model.ForwardRequest;
import de.servicehealth.vau.VauConfig;
import de.servicehealth.vau.VauFacade;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MultivaluedHashMap;
import jakarta.ws.rs.core.MultivaluedMap;
import jakarta.ws.rs.core.Response;
import org.apache.commons.lang3.tuple.Pair;
import org.apache.cxf.feature.Feature;
import org.apache.cxf.jaxrs.client.WebClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static de.servicehealth.utils.ServerUtils.getBackendUrl;
import static de.servicehealth.vau.VauClient.X_INSURANT_ID;
import static de.servicehealth.vau.VauClient.X_KONNEKTOR;
import static de.servicehealth.vau.VauClient.X_SUBJECT;
import static de.servicehealth.vau.VauClient.X_WORKPLACE;
import static jakarta.ws.rs.core.HttpHeaders.ACCEPT;
import static jakarta.ws.rs.core.HttpHeaders.ACCEPT_ENCODING;
import static jakarta.ws.rs.core.HttpHeaders.CONTENT_LENGTH;
import static jakarta.ws.rs.core.HttpHeaders.CONTENT_TYPE;
import static jakarta.ws.rs.core.MediaType.APPLICATION_JSON_PATCH_JSON_TYPE;
import static jakarta.ws.rs.core.MediaType.APPLICATION_JSON_TYPE;

public class FhirProxyService extends BaseProxyService implements IFhirProxy {

    private static final Logger log = LoggerFactory.getLogger(FhirProxyService.class.getName());

    private final String backend;
    private final String pathPrefix;
    private final WebClient apiClient;
    private final EpaMXBeanRegistry epaMXBeanRegistry;

    public FhirProxyService(
        String backend,
        EpaConfig epaConfig,
        VauConfig vauConfig,
        VauFacade vauFacade,
        ClientFactory clientFactory,
        EpaMXBeanRegistry epaMXBeanRegistry,
        Set<String> maskedHeaders,
        Set<String> maskedAttributes,
        List<Feature> features
    ) throws Exception {
        this(
            backend, epaConfig.getMedicationServiceApiUrl(), "fhir", vauConfig, vauFacade, clientFactory,
            epaMXBeanRegistry, maskedHeaders, maskedAttributes, features
        );
    }

    /**
     * @param serviceUrl FHIR base URL of the ePA service with the [epa-backend] placeholder
     * @param pathPrefix first segment of the epa4all path that is replaced by the FHIR base URL, e.g. "fhir" or "mhd"
     */
    public FhirProxyService(
        String backend,
        String serviceUrl,
        String pathPrefix,
        VauConfig vauConfig,
        VauFacade vauFacade,
        ClientFactory clientFactory,
        EpaMXBeanRegistry epaMXBeanRegistry,
        Set<String> maskedHeaders,
        Set<String> maskedAttributes,
        List<Feature> features
    ) throws Exception {
        String apiUrl = getBackendUrl(backend, serviceUrl);

        this.backend = backend;
        this.pathPrefix = pathPrefix;
        this.epaMXBeanRegistry = epaMXBeanRegistry;

        apiClient = setup(apiUrl, clientFactory, vauConfig, vauFacade, maskedHeaders, maskedAttributes, true, features);
    }

    public Response forward(
        boolean isGet,
        boolean ui5,
        String fhirPath,
        String baseQuery,
        HttpHeaders headers,
        byte[] body,
        Map<String, String> xHeaders
    ) {
        MultivaluedMap<String, String> map = new MultivaluedHashMap<>(xHeaders.entrySet()
            .stream()
            .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue))
        );

        String query = excludeQueryParams(baseQuery, Set.of(X_SUBJECT, X_INSURANT_ID, X_KONNEKTOR, X_WORKPLACE));
        String q = query == null || query.isEmpty() ? "" : "?" + query;
        log.info(String.format("Fhir Forwarding %s%s", fhirPath, q));

        boolean xml = isXmlRequested(headers == null ? null : headers.getHeaderString(ACCEPT), query);
        List<Pair<String, String>> acceptHeaders = List.of(
            Pair.of(ACCEPT_ENCODING, "gzip"),
            Pair.of(ACCEPT, xml ? "application/fhir+xml" : "application/fhir+json")
        );
        List<Pair<String, String>> contentHeaders = buildContentHeaders(
            body, headers == null ? null : headers.getHeaderString(CONTENT_TYPE)
        );
        List<Pair<String, String>> additionalHeaders = extractAdditionalHeaders(headers);
        ForwardRequest forwardRequest = new ForwardRequest(isGet, acceptHeaders, contentHeaders, additionalHeaders, body);
        epaMXBeanRegistry.registerRequest(backend);
        FhirResponse response = apiClient
            .headers(map)
            .replacePath(toBackendPath(fhirPath, pathPrefix))
            .replaceQuery(query)
            .post(forwardRequest, FhirResponse.class);

        Response.ResponseBuilder builder = Response.status(response.getStatus()).entity(response.getPayload());
        response.getHeaders().forEach(p -> {
            if (!isFramingHeader(p.getKey())) {
                builder.header(p.getKey(), p.getValue());
            }
        });
        String backendContentType = response.getHeaders().stream()
            .filter(p -> CONTENT_TYPE.equalsIgnoreCase(p.getKey()))
            .map(Pair::getValue)
            .findFirst()
            .orElse(null);
        if (ui5) {
            builder.type(APPLICATION_JSON_PATCH_JSON_TYPE);
        } else if (backendContentType != null) {
            builder.type(backendContentType);
        } else {
            builder.type(APPLICATION_JSON_TYPE);
        }
        return builder.build();
    }

    /** "mhd/DocumentReference" -> "/DocumentReference" (relative to the FHIR base URL of the service) */
    static String toBackendPath(String path, String pathPrefix) {
        if (path.equals(pathPrefix)) {
            return "";
        }
        if (path.startsWith(pathPrefix + "/")) {
            return path.substring(pathPrefix.length());
        }
        return path.startsWith("/") ? path : "/" + path;
    }

    // _format overrides Accept, see https://hl7.org/fhir/http.html#mime-type
    static boolean isXmlRequested(String acceptHeader, String query) {
        if (query != null) {
            for (String param : query.split("&")) {
                String[] kv = param.split("=", 2);
                if (kv.length == 2 && kv[0].equalsIgnoreCase("_format")) {
                    // the query arrives percent-decoded via UriInfo.getQuery() (/fhir) or raw (/mhd)
                    return kv[1].contains("application/fhir+xml") || kv[1].toLowerCase().contains("application%2ffhir%2bxml");
                }
            }
        }
        return acceptHeader != null && acceptHeader.contains("application/fhir+xml");
    }

    private static final Set<String> FORWARDED_HEADERS = Set.of(
        "x-requesting-organization"
    );

    private List<Pair<String, String>> extractAdditionalHeaders(HttpHeaders headers) {
        List<Pair<String, String>> result = new ArrayList<>();
        if (headers != null) {
            headers.getRequestHeaders().forEach((name, values) -> {
                if (FORWARDED_HEADERS.contains(name.toLowerCase())) {
                    values.forEach(value -> result.add(Pair.of(name, value)));
                }
            });
        }
        return result;
    }

    // The body is passed through unchanged, so it must keep the media type the caller declared
    static List<Pair<String, String>> buildContentHeaders(byte[] body, String contentType) {
        if (body == null || body.length == 0) {
            return List.of();
        } else {
            return List.of(
                Pair.of(CONTENT_TYPE, contentType == null ? "application/fhir+json" : contentType),
                Pair.of(CONTENT_LENGTH, String.valueOf(body.length))
            );
        }
    }
}
