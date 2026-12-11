package de.servicehealth.epa4all.xds.structure;

import de.servicehealth.epa4all.xds.ebrim.StructureDefinition;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** IG selection by the {@code ig} query parameter: an exact file name wins over the substring match. */
class StructureDefinitionServiceTest {

    private StructureDefinitionService service;

    @BeforeEach
    void loadSchemas() {
        service = new StructureDefinitionService();
        service.schemasFolderPath = "src/main/resources/ig-schema";
        service.defaultSchema = "ig-pdf_fallback_V_1.json";
        service.onStart(null);
    }

    @ParameterizedTest
    @CsvSource({
        "eau, ig-eau.json",
        "eau_V_1_1, ig-eau_V_1_1.json",
        "eau_V_1_1-1, ig-eau_V_1_1-1.json",
        "eau_V_1_2, ig-eau_V_1_2.json",
        "childsrecord, ig-childsrecord.json",
        "mothersrecord, ig-mothersrecord.json",
        "vaccination, ig-vaccination.json",
        "laboratory_V_1_0, ig-laboratory_V_1_0.json",
        "ig-eau_V_1_1.json, ig-eau_V_1_1.json",
        "eau_V_1_1.json, ig-eau_V_1_1.json"
    })
    void exactFileNameWins(String ig, String expectedFile) {
        assertEquals(expectedFile, service.findByIgName(ig).map(Map.Entry::getKey).orElse(null));
    }

    @Test
    void substringMatchIsDeterministic() {
        // no exact file: the first matching file name in sort order
        assertEquals("ig-eau_V_1_1-1.json", service.findByIgName("eau_V_1").map(Map.Entry::getKey).orElseThrow());
        assertEquals("ig-dmp_asthma_V_4.json", service.findByIgName("dmp_asthma").map(Map.Entry::getKey).orElseThrow());
    }

    @Test
    void blankOrUnknownIgSelectsNothing() {
        assertTrue(service.findByIgName(null).isEmpty());
        assertTrue(service.findByIgName(" ").isEmpty());
        assertTrue(service.findByIgName("no-such-ig").isEmpty());
    }

    @Test
    void eauVersionsHaveTheirOwnSchema() {
        StructureDefinition v11 = service.getStructureDefinition("t", "eau_V_1_1", ExtrinsicContext.defaultExtrinsicContext);
        StructureDefinition v111 = service.getStructureDefinition("t", "eau_V_1_1-1", ExtrinsicContext.defaultExtrinsicContext);
        StructureDefinition v12 = service.getStructureDefinition("t", "eau_V_1_2", ExtrinsicContext.defaultExtrinsicContext);
        assertEquals("1.1.0", v11.getGuidelineDefinition().getVersion());
        assertEquals("1.1.1", v111.getGuidelineDefinition().getVersion());
        assertEquals("Incapacity to Work Certificate Version 1.2", v12.getName());
    }

    @Test
    void withoutIgTheDefaultSchemaIsUsed() {
        Optional<Map.Entry<String, StructureDefinition>> fallback = service.findByIgName("ig-pdf_fallback_V_1.json");
        assertSame(fallback.orElseThrow().getValue(),
            service.getStructureDefinition("t", null, ExtrinsicContext.defaultExtrinsicContext));
    }

    /**
     * MIO Laborbefund: classCode/typeCode of the MHD Service for a MIO Laborbefund (gemIG_MIO_Laborbefund 1.0.0, technical use
     * cases); formatCode and the KDL version of the eventCode are the interim values the ePA accepts (SPEC.md of mio-laborbefund).
     */
    @Test
    @SuppressWarnings("rawtypes")
    void laboratoryReportHasTheMetadataOfTheIg() {
        StructureDefinition lab = service.getStructureDefinition("t", "laboratory_V_1_0", ExtrinsicContext.defaultExtrinsicContext);
        Map<String, Object> metadata = new java.util.HashMap<>();
        lab.getElements().getFirst().getMetadata().forEach(fd -> metadata.put(fd.getName(), fd.getValue()));
        assertEquals("LAB", ((Map) metadata.get("documentEntry.classCode")).get("code"));
        assertEquals("BEFU", ((Map) metadata.get("documentEntry.typeCode")).get("code"));
        assertEquals("urn:ihe:iti:xds:2017:mimeTypeSufficient", ((Map) metadata.get("documentEntry.formatCode")).get("code"));
        assertEquals("1.3.6.1.4.1.19376.1.2.3", ((Map) metadata.get("documentEntry.formatCode")).get("codeSystem"));
        assertEquals("LB120107", ((Map) metadata.get("documentEntry.eventCodeList")).get("code"));
        assertEquals("1.2.276.0.76.5.553", ((Map) metadata.get("documentEntry.eventCodeList")).get("codeSystem"));
        assertEquals(List.of("application/fhir+xml"), metadata.get("documentEntry.mimeType"));
        assertEquals("reports", ((Map) lab.getMetadata().getValue()).get("code"));
    }

    /**
     * A downloaded document is assigned by formatCode and mimeType first: typeCode BEFU + FHIR XML is shared by ePKA and
     * Laborbefund; mimeTypeSufficient is shared by the PDF fallback (application/pdf) and the Laborbefund (FHIR XML).
     */
    @Test
    void formatCodeDecidesBeforeTypeCode() {
        ClassificationContext befu = new ClassificationContext("BEFU", "1.3.6.1.4.1.19376.3.276.1.5.9");
        String formatSystem = "1.3.6.1.4.1.19376.3.276.1.5.6";
        ExtrinsicContext epka = new ExtrinsicContext(null, null, null, null, "application/fhir+xml",
            new ClassificationContext("urn:gematik:ig:pka:v1.0", formatSystem), befu, null);
        ExtrinsicContext lab = new ExtrinsicContext(null, null, null, null, "application/fhir+xml",
            new ClassificationContext("urn:ihe:iti:xds:2017:mimeTypeSufficient", "1.3.6.1.4.1.19376.1.2.3"), befu, null);
        assertEquals("Patient Summary", service.getStructureDefinition("t", null, epka).getName());
        assertEquals("Laboratory Report", service.getStructureDefinition("t", null, lab).getName());
        ExtrinsicContext pdf = new ExtrinsicContext(null, null, null, null, "application/pdf",
            new ClassificationContext("urn:ihe:iti:xds:2017:mimeTypeSufficient", "1.3.6.1.4.1.19376.1.2.3"), befu, null);
        assertEquals("eDMP-PDF", service.getStructureDefinition("t", null, pdf).getName());
    }
}
