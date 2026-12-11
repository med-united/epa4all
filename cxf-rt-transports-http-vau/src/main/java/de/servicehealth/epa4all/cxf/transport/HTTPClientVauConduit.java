package de.servicehealth.epa4all.cxf.transport;

import de.servicehealth.epa4all.cxf.model.EmptyRequest;
import de.servicehealth.vau.VauConfig;
import org.apache.commons.lang3.tuple.Pair;
import org.apache.cxf.Bus;
import org.apache.cxf.binding.soap.Soap12;
import org.apache.cxf.message.Message;
import org.apache.cxf.message.MessageContentsList;
import org.apache.cxf.service.model.EndpointInfo;
import org.apache.cxf.transport.http.Address;
import org.apache.cxf.transport.http.HttpClientHTTPConduit;
import org.apache.cxf.transports.http.configuration.HTTPClientPolicy;
import org.apache.cxf.ws.addressing.EndpointReferenceType;

import java.io.IOException;
import java.lang.reflect.Type;
import java.net.URI;
import java.net.http.HttpClient;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static com.google.common.net.HttpHeaders.CONNECTION;
import static com.google.common.net.HttpHeaders.KEEP_ALIVE;
import static de.servicehealth.utils.ServerUtils.findHeader;
import static de.servicehealth.vau.VauClient.VAU_CID;
import static de.servicehealth.vau.VauClient.VAU_NON_PU_TRACING;
import static de.servicehealth.vau.VauClient.VAU_NP;
import static jakarta.ws.rs.core.HttpHeaders.ACCEPT;
import static jakarta.ws.rs.core.HttpHeaders.CONTENT_TYPE;
import static jakarta.ws.rs.core.MediaType.APPLICATION_OCTET_STREAM;
import static org.apache.cxf.message.Message.ENDPOINT_ADDRESS;
import static org.apache.cxf.message.Message.HTTP_REQUEST_METHOD;
import static org.apache.cxf.message.Message.PROTOCOL_HEADERS;
import static org.apache.cxf.message.Message.REQUEST_URI;
import static org.apache.cxf.transport.http.Headers.EMPTY_REQUEST_PROPERTY;

@SuppressWarnings("rawtypes")
public class HTTPClientVauConduit extends HttpClientHTTPConduit {

    public static final String VAU_METHOD_PATH = "VAU-METHOD-PATH";
    public static final String POST_METHOD = "POST";

    private final VauConfig vauConfig;

    public HTTPClientVauConduit(Bus b, EndpointInfo ei, EndpointReferenceType t, VauConfig vauConfig) throws IOException {
        super(b, ei, t);
        this.vauConfig = vauConfig;
    }

    @SuppressWarnings("unchecked")
    @Override
    protected void setupConnection(Message message, Address address, HTTPClientPolicy csPolicy) throws IOException {
        String vauCid = (String) message.get(VAU_CID);
        if (vauCid == null) {
            throw new IOException("Vau CID is not fetched while Vau handshake");
        }
        String vauNonPUTracing = (String) message.get(VAU_NON_PU_TRACING);

        String str = address.getString().replace("+vau", "");
        URI uri = URI.create(str);
        String port = uri.getPort() < 0 ? "" : ":" + uri.getPort();
        String vauUri = uri.getScheme() + "://" + uri.getHost() + port + vauCid;
        Address a = new Address(vauUri, URI.create(vauUri));

        String method = (String) message.get(HTTP_REQUEST_METHOD);
        Object soapVersion = message.get("org.apache.cxf.binding.soap.SoapVersion");
        String endpoint = (String) message.get(ENDPOINT_ADDRESS);
        endpoint = endpoint.replace(vauCid, "").replace("https:", "https+vau:");
        message.put(ENDPOINT_ADDRESS, endpoint);
        String fullPath = requestTarget(endpoint);

        boolean post = POST_METHOD.equals(method);
        if (!post && !(soapVersion instanceof Soap12)) {
            message.put(HTTP_REQUEST_METHOD, POST_METHOD);

            // SOAP
            if (method == null) {
                method = POST_METHOD;
            } else {
                message.put(EMPTY_REQUEST_PROPERTY, false);
                message.setContent(List.class, new MessageContentsList(new EmptyRequest()));
                message.put(Type.class, EmptyRequest.class);
                message.put("proxy.method.parameter.body.index", -1);
            }
        }
        String methodPath = (method == null ? "POST" : method) + " " + fullPath;;

        message.put(CONTENT_TYPE, APPLICATION_OCTET_STREAM);
        message.put(ACCEPT, APPLICATION_OCTET_STREAM);
        message.put(REQUEST_URI, vauUri);
        message.put(VAU_METHOD_PATH, methodPath);
        message.getExchange().put(VAU_CID, vauCid);

        Object map = message.computeIfAbsent(PROTOCOL_HEADERS, k -> new HashMap<>());
        if (map instanceof Map headers) {
            Optional<Pair<String, String>> connectionOpt = findHeader(headers, CONNECTION);
            if (connectionOpt.isEmpty() || !connectionOpt.get().getValue().contains("Upgrade")) {
                headers.put(CONNECTION, List.of(KEEP_ALIVE));
            }
            headers.put(CONTENT_TYPE, List.of(APPLICATION_OCTET_STREAM));
            headers.put(ACCEPT, List.of(APPLICATION_OCTET_STREAM));
            if (vauConfig.isTracingEnabled()) {
                headers.put(VAU_NON_PU_TRACING, List.of(vauNonPUTracing));
            }
            if (soapVersion == null) {
                headers.put(VAU_METHOD_PATH, List.of(methodPath));
            }
            headers.put(VAU_CID, List.of(vauCid));

            Object np = message.get(VAU_NP);
            if (np != null) {
                headers.put(VAU_NP, List.of(np));
            }
        }
        super.setupConnection(message, a, csPolicy);
    }

    @Override
    public void close(Message msg) throws IOException {
        Object soapVersion = msg.get("org.apache.cxf.binding.soap.SoapVersion");
        if (soapVersion != null) {
            HttpClient httpClient = msg.get(HttpClient.class);
            super.close(msg);
            msg.put(HttpClient.class, httpClient);
        } else {
            super.close(msg);
        }
    }

    /**
     * Request target of the inner HTTP request: path and query as they are encoded in the endpoint address.
     * The decoded form would put spaces and other reserved characters into the request line
     * (e.g. {@code _content=Diabetes AND Insulin}), which the ePA rejects.
     */
    static String requestTarget(String endpoint) {
        URI endpointUri = URI.create(endpoint);
        String path = endpointUri.getRawPath();
        String query = endpointUri.getRawQuery();
        return path + (query == null || query.trim().isEmpty() ? "" : "?" + query);
    }
}
