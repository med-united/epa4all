package de.servicehealth.epa4all.mio.dgmp;

import ca.uhn.fhir.context.FhirContext;
import ca.uhn.fhir.parser.IParser;
import ca.uhn.fhir.parser.StrictErrorHandler;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.hl7.fhir.instance.model.api.IBaseResource;
import org.hl7.fhir.r4.model.Dosage;
import org.hl7.fhir.r4.model.Extension;
import org.hl7.fhir.r4.model.MedicationRequest;
import org.hl7.fhir.r4.model.Parameters;
import org.hl7.fhir.r4.model.Resource;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Examples of medunited.mio.dgmp (src/main/resources/mio/dgmp/examples): operation inputs of the gematik IG
 * epa-medication 1.3.0, bodies sent by the library to the ePA reference environment and its answers.
 * All parse strictly with HAPI; every eMP entry follows EMPMedicationRequest and DosageDgMP (mio/mio-dgmp/SPEC.md 5).
 */
class DgmpExamplesTest {

    static final Path EXAMPLES = Path.of("src/main/resources/mio/dgmp/examples");
    static final Path TERMINOLOGY = Path.of("src/main/ui5/medunited/mio/dgmp/model/terminology.json");
    static final String CONTEXT = "https://gematik.de/fhir/epa-medication/StructureDefinition/context-extension";
    static final String RENDERED = "http://hl7.org/fhir/5.0/StructureDefinition/extension-MedicationRequest.renderedDosageInstruction";
    static final String GENERATED_META = "http://ig.fhir.de/igs/medication/StructureDefinition/GeneratedDosageInstructionsMeta";
    static final String KVID10 = "http://fhir.de/sid/gkv/kvid-10";
    static final String DOSE_UNIT = "https://fhir.kbv.de/CodeSystem/KBV_CS_SFHIR_BMP_DOSIEREINHEIT";

    static final FhirContext FHIR = FhirContext.forR4();

    static IParser strictParser() {
        return FHIR.newJsonParser().setParserErrorHandler(new StrictErrorHandler());
    }

    static List<Path> examples() throws IOException {
        try (Stream<Path> files = Files.list(EXAMPLES)) {
            return files.filter(p -> p.toString().endsWith(".json")).sorted().toList();
        }
    }

    static IBaseResource parse(Path file) throws IOException {
        return strictParser().parseResource(Files.readString(file));
    }

    @TestFactory
    Stream<DynamicTest> examplesParseStrictly() throws IOException {
        List<Path> examples = examples();
        assertTrue(examples.size() >= 8, "examples missing in " + EXAMPLES);
        return examples.stream().map(file -> DynamicTest.dynamicTest(file.getFileName().toString(),
            () -> assertNotNull(parse(file))));
    }

    @TestFactory
    Stream<DynamicTest> empEntriesFollowTheProfile() throws IOException {
        return examples().stream().flatMap(file -> {
            try {
                return parse(file) instanceof Parameters parameters
                    ? parameters.getParameter().stream()
                    .filter(p -> "empEntry".equals(p.getName()) && p.getResource() instanceof MedicationRequest)
                    .map(p -> DynamicTest.dynamicTest(file.getFileName().toString(),
                        () -> assertEmpEntry((MedicationRequest) p.getResource())))
                    : Stream.empty();
            } catch (IOException e) {
                throw new IllegalStateException(e);
            }
        });
    }

    static void assertEmpEntry(MedicationRequest entry) {
        Extension context = entry.getExtensionByUrl(CONTEXT);
        assertNotNull(context, "context extension");
        assertEquals("EMP", context.getValue().primitiveValue());
        assertEquals(MedicationRequest.MedicationRequestIntent.PLAN, entry.getIntent());
        assertNotNull(entry.getStatus(), "status");
        assertEquals(KVID10, entry.getSubject().getIdentifier().getSystem());
        assertNotNull(entry.getAuthoredOn(), "authoredOn");
        assertTrue(entry.hasMedicationReference(), "medicationReference");
        assertFalse(entry.getDosageInstruction().isEmpty(), "dosageInstruction 1..*");
        assertDosage(entry);
    }

    /** DosageDgMP: free text (exactly one Dosage, only text) xor structured (timing + doseAndRate, rendered text + meta) */
    static void assertDosage(MedicationRequest entry) {
        List<Dosage> dosages = entry.getDosageInstruction();
        Extension rendered = entry.getExtensionByUrl(RENDERED);
        boolean freeText = dosages.stream().anyMatch(Dosage::hasText);
        if (freeText) {
            assertEquals(1, dosages.size(), "free text: exactly one Dosage");
            assertFalse(dosages.get(0).hasTiming() || dosages.get(0).hasDoseAndRate(), "free text without structure");
            if (rendered != null) {
                assertEquals(dosages.get(0).getText(), rendered.getValue().primitiveValue(), "FreeTextMatchesRenderedText");
            }
            return;
        }
        assertNotNull(rendered, "structured dosage needs renderedDosageInstruction");
        assertNotNull(entry.getExtensionByUrl(GENERATED_META), "structured dosage needs GeneratedDosageInstructionsMeta");
        for (Dosage dosage : dosages) {
            assertTrue(dosage.getTiming().hasRepeat(), "timing.repeat");
            assertEquals(DOSE_UNIT, dosage.getDoseAndRateFirstRep().getDoseQuantity().getSystem());
        }
    }

    @Test
    void addEmpEntryOutputReturnsEntryMedicationAndProvenances() throws IOException {
        Parameters output = (Parameters) parse(EXAMPLES.resolve("add-emp-entry-output.json"));
        List<String> names = output.getParameter().stream().map(Parameters.ParametersParameterComponent::getName).toList();
        assertEquals(List.of("empEntry", "medication", "relatedActivity", "relatedChronology"), names);
        Resource entry = output.getParameterFirstRep().getResource();
        assertEquals("https://gematik.de/fhir/sid/emp-identifier", ((MedicationRequest) entry).getIdentifierFirstRep().getSystem());
    }

    @Test
    void terminologyHasTheKbvCodeSystems() throws IOException {
        JsonNode terminology = new ObjectMapper().readTree(TERMINOLOGY.toFile());
        assertEquals(DOSE_UNIT, terminology.path("doseUnit").path("system").asText());
        assertEquals(33, terminology.path("doseUnit").path("concept").size());
        assertEquals("https://fhir.kbv.de/CodeSystem/KBV_CS_SFHIR_KBV_DARREICHUNGSFORM", terminology.path("doseForm").path("system").asText());
        assertTrue(terminology.path("doseForm").path("concept").size() > 200);
        assertTrue(terminology.path("doseUnit").path("concept").findValuesAsText("code").contains("1"));
        assertTrue(terminology.path("doseForm").path("concept").findValuesAsText("code").contains("TAB"));
    }
}
