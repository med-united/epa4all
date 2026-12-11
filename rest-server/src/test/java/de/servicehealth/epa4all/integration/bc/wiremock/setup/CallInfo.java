package de.servicehealth.epa4all.integration.bc.wiremock.setup;

import org.apache.commons.lang3.tuple.Pair;

import java.util.ArrayList;
import java.util.List;

import static jakarta.ws.rs.core.MediaType.APPLICATION_JSON;

public class CallInfo {
    List<Pair<String, String>> innerHeaders = new ArrayList<>();
    String errorHeader;
    String contentType;
    byte[] payload;
    int status = 200;
    // status of the inner (VAU-encrypted) HTTP response only, the outer VAU response stays 200 like at the ePA
    Integer innerStatus;

    public CallInfo withInnerHeaders(List<Pair<String, String>> innerHeaders) {
        this.innerHeaders = new ArrayList<>(innerHeaders);
        return this;
    }

    public CallInfo withErrorHeader(String errorHeader) {
        this.errorHeader = errorHeader;
        return this;
    }

    public CallInfo withJsonPayload(byte[] payload) {
        this.payload = payload;
        contentType = APPLICATION_JSON;
        return this;
    }

    public CallInfo withPayload(byte[] payload, String contentType) {
        this.payload = payload;
        this.contentType = contentType;
        return this;
    }

    public CallInfo withPdfPayload(byte[] payload) {
        this.payload = payload;
        contentType = "application/pdf";
        return this;
    }

    public CallInfo withInnerStatus(int innerStatus) {
        this.innerStatus = innerStatus;
        return this;
    }

    public CallInfo withStatus(int status) {
        this.status = status;
        return this;
    }
}