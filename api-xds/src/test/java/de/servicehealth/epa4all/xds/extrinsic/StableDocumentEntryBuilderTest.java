package de.servicehealth.epa4all.xds.extrinsic;

import de.servicehealth.epa4all.xds.classification.de.FormatCodeClassificationBuilder;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static de.servicehealth.epa4all.xds.classification.de.FormatCodeClassificationBuilder.MIME_TYPE_SUFFICIENT_REPRESENTATION;
import static org.junit.jupiter.api.Assertions.assertEquals;

class StableDocumentEntryBuilderTest {

    @Test
    void singleCodeIsKept() {
        Map<String, String> code = Map.of("code", "MEDI");
        assertEquals(code, StableDocumentEntryBuilder.currentCode(code));
    }

    @Test
    void deprecatedCodeOfAListIsSkipped() {
        // ig-dentalrecord.json: typeCode PATD is deprecated since 2023-01-01, ABRE is current
        Map<String, String> patd = Map.of("code", "PATD", "deprecatedFrom", "2023-01-01");
        Map<String, String> abre = Map.of("code", "ABRE");
        assertEquals(abre, StableDocumentEntryBuilder.currentCode(List.of(patd, abre)));
    }

    @Test
    void codeDeprecatedInTheFutureIsStillCurrent() {
        Map<String, String> later = Map.of("code", "A", "deprecatedFrom", "2999-01-01");
        assertEquals(later, StableDocumentEntryBuilder.currentCode(List.of(later, Map.of("code", "B"))));
    }

    @Test
    void listOfMimeTypesIsNotTouched() {
        List<String> mimeTypes = List.of("application/fhir+xml", "application/pdf");
        assertEquals(mimeTypes, StableDocumentEntryBuilder.currentCode(mimeTypes));
    }

    @Test
    void formatCodeOfTheIgIsRegistered() {
        // A_14760: the ePA rejects the upload when the formatCode does not match the IG
        String code = new FormatCodeClassificationBuilder()
            .withMimeType("application/fhir+xml")
            .withNodeRepresentation("urn:gematik:ig:Impfausweis:v1.1.0")
            .build()
            .getNodeRepresentation();
        assertEquals("urn:gematik:ig:Impfausweis:v1.1.0", code);
    }

    @Test
    void formatCodeFallsBackToMimeTypeSufficient() {
        assertEquals(MIME_TYPE_SUFFICIENT_REPRESENTATION, new FormatCodeClassificationBuilder().build().getNodeRepresentation());
        assertEquals(MIME_TYPE_SUFFICIENT_REPRESENTATION, new FormatCodeClassificationBuilder()
            .withMimeType("application/pdf")
            .withNodeRepresentation("urn:gematik:ig:something")
            .build()
            .getNodeRepresentation());
    }

    @Test
    void mimeTypeSufficientHasTheIheCodingScheme() {
        // medical images have no formatCode in their IG: without a codingScheme slot the registry rejects the upload
        var slots = new FormatCodeClassificationBuilder().withMimeType("application/pdf").build().getSlot();
        assertEquals(1, slots.size());
        assertEquals("1.3.6.1.4.1.19376.1.2.3", slots.getFirst().getValueList().getValue().getFirst());
    }
}
