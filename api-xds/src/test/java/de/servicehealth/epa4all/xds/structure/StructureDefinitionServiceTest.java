package de.servicehealth.epa4all.xds.structure;

import de.servicehealth.epa4all.xds.ebrim.StructureDefinition;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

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
}
