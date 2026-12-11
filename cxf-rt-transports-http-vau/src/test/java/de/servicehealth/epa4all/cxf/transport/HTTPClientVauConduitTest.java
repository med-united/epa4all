package de.servicehealth.epa4all.cxf.transport;

import org.junit.jupiter.api.Test;

import static de.servicehealth.epa4all.cxf.transport.HTTPClientVauConduit.requestTarget;
import static org.junit.jupiter.api.Assertions.assertEquals;

class HTTPClientVauConduitTest {

    @Test
    void pathWithoutQuery() {
        assertEquals(
            "/epa/medication/api/v1/fhir/Medication",
            requestTarget("https+vau://epa-as-1.ref.epa4all.de:443/epa/medication/api/v1/fhir/Medication")
        );
    }

    @Test
    void queryStaysEncoded() {
        // full-text search of the MHD API (gemSpec ePA MHD IG 1.1.2): operators are separated by spaces
        assertEquals(
            "/epa/mhd/api/v1/fhir/DocumentReference?patient.identifier=http%3A//fhir.de/sid/gkv/kvid-10%7CX110624006"
                + "&status=current&_content=Diabetes%20AND%20Insulin",
            requestTarget("https+vau://epa-as-1.ref.epa4all.de:443/epa/mhd/api/v1/fhir/DocumentReference"
                + "?patient.identifier=http%3A//fhir.de/sid/gkv/kvid-10%7CX110624006"
                + "&status=current&_content=Diabetes%20AND%20Insulin")
        );
    }

    @Test
    void phraseInQuotes() {
        assertEquals(
            "/epa/mhd/api/v1/fhir/DocumentReference?_content=%22Diabetes%20mellitus%22",
            requestTarget("https+vau://host/epa/mhd/api/v1/fhir/DocumentReference?_content=%22Diabetes%20mellitus%22")
        );
    }

    @Test
    void emptyQueryIsDropped() {
        assertEquals("/epa/basic/api/v1/ps/entitlements", requestTarget("https+vau://host/epa/basic/api/v1/ps/entitlements?"));
    }
}
