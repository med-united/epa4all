package de.servicehealth.epa4all.mio.childsrecord;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.servicehealth.epa4all.mio.AbstractMioExampleTest;
import org.hl7.fhir.r4.model.Bundle;
import org.hl7.fhir.r4.model.Composition;
import org.hl7.fhir.r4.model.DiagnosticReport;
import org.hl7.fhir.r4.model.Encounter;
import org.hl7.fhir.r4.model.Observation;
import org.hl7.fhir.r4.model.Organization;
import org.hl7.fhir.r4.model.Patient;
import org.hl7.fhir.r4.model.Practitioner;
import org.hl7.fhir.r4.model.Reference;
import org.hl7.fhir.r4.model.Resource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import java.io.InputStream;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ChildsrecordExamplesTest extends AbstractMioExampleTest {

    private static final String KBV = "https://fhir.kbv.de/StructureDefinition/";
    private static final String TEST_KVNR = "X110485291";
    /** bundle type of the U-Heft → document type in the formatCode of the IG (urn:gematik:ig:Kinderuntersuchungsheft<type>:v<version>) */
    private static final Map<String, String> FORMAT = Map.of(
        "CMR", "Untersuchungen",
        "PC", "Teilnahmekarte",
        "PN", "Notizen");
    /** profile version → IG of the ePA */
    private static final Map<String, String> IG = Map.of(
        "1.0.0", "childsrecord",
        "1.0.1", "childsrecord_V1_0_1");

    @Override
    protected String mioId() {
        return "childsrecord";
    }

    @Override
    protected List<String> igNames() {
        return List.of("childsrecord_V1_0_1", "childsrecord");
    }

    @Override
    protected String uploadContentType() {
        return "application/fhir+xml";
    }

    @Override
    protected String bundleProfilePrefix() {
        return KBV + "KBV_PR_MIO_";
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void everyExampleIsAnUHeftBundleWithAFormatCodeOfItsIg(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        String profile = bundle.getMeta().getProfile().getFirst().getValue();
        String type = profile.replaceFirst("^" + KBV + "KBV_PR_MIO_([A-Z]+)_Bundle\\|.*$", "$1");
        assertTrue(FORMAT.containsKey(type), example.getFileName() + ": " + profile);
        String version = profile.substring(profile.indexOf('|') + 1);
        assertTrue(IG.containsKey(version), example.getFileName() + ": version " + version);
        String formatCode = "urn:gematik:ig:Kinderuntersuchungsheft" + FORMAT.get(type) + ":v" + version;
        assertTrue(igFormatCodes(IG.get(version)).contains(formatCode), "IG " + IG.get(version) + " has " + formatCode);
        assertEquals("urn:ietf:rfc:" + Map.of("CMR", "3936", "PC", "3937", "PN", "3938").get(type),
            bundle.getIdentifier().getSystem(), "Bundle.identifier.system");
        // every resource of the bundle uses the same profile version
        for (Bundle.BundleEntryComponent entry : bundle.getEntry()) {
            entry.getResource().getMeta().getProfile().forEach(p ->
                assertTrue(p.getValue().endsWith("|" + version), example.getFileName() + ": " + p.getValue()));
        }
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void everyExampleBelongsToTheTestPatient(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        Patient patient = only(bundle, Patient.class);
        assertTrue(patient.getIdentifier().stream().anyMatch(i -> TEST_KVNR.equals(i.getValue())),
            example.getFileName() + " must use the test KVNR " + TEST_KVNR);
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void compositionIsFirstEntryAndEveryReferenceResolves(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        assertTrue(bundle.getEntryFirstRep().getResource() instanceof Composition, "A FHIR document starts with its Composition");
        Set<String> fullUrls = bundle.getEntry().stream().map(Bundle.BundleEntryComponent::getFullUrl).collect(Collectors.toSet());
        List<String> references = new ArrayList<>();
        for (Bundle.BundleEntryComponent entry : bundle.getEntry()) {
            FHIR.newTerser().getAllPopulatedChildElementsOfType(entry.getResource(), Reference.class).stream()
                .map(Reference::getReference).filter(r -> r != null).forEach(references::add);
        }
        assertFalse(references.isEmpty());
        references.forEach(r -> assertTrue(fullUrls.contains(r), example.getFileName() + ": unresolved reference " + r));
    }

    @Test
    void bothIgVersionsAndAllThreeDocumentTypesHaveExamples() throws Exception {
        Set<String> profiles = new java.util.HashSet<>();
        for (Path example : examples()) {
            String profile = parseBundle(example).getMeta().getProfile().getFirst().getValue();
            profiles.add(profile.substring(KBV.length()));
        }
        assertTrue(profiles.containsAll(List.of("KBV_PR_MIO_CMR_Bundle|1.0.0", "KBV_PR_MIO_CMR_Bundle|1.0.1",
            "KBV_PR_MIO_PC_Bundle|1.0.1", "KBV_PR_MIO_PN_Bundle|1.0.1")), profiles.toString());
    }

    @Test
    void fullExampleFillsTheObjectPage() throws Exception {
        Bundle bundle = parseBundle(example("childsrecord-u2-full.xml"));
        Composition composition = only(bundle, Composition.class);
        assertEquals("U2", composition.getTitle());
        assertTrue(composition.getSection().size() >= 6, "sections of the U2");
        assertTrue(composition.getSection().stream().anyMatch(Composition.SectionComponent::hasEmptyReason), "section without data");
        assertFalse(resources(bundle, DiagnosticReport.class).isEmpty(), "body measures");
        assertFalse(resources(bundle, Practitioner.class).isEmpty() || resources(bundle, Organization.class).isEmpty());
    }

    /** Output of the create mode (templates + XMLModel): what the KBV profiles of the U7 require. */
    @Test
    void createdExampleContainsAllRequiredElements() throws Exception {
        Bundle bundle = parseBundle(example("childsrecord-created-by-ui.xml"));
        assertTrue(bundle.hasIdentifier() && bundle.hasTimestamp());
        Composition composition = only(bundle, Composition.class);
        assertEquals(KBV + "KBV_PR_MIO_CMR_Composition_U7|1.0.1", composition.getMeta().getProfile().getFirst().getValue());
        assertTrue(composition.hasAuthor() && composition.hasDate() && composition.hasEncounter() && composition.hasExtension());
        assertEquals("U7", composition.getTitle());
        assertEquals(List.of("423374008", "281575007", "425044008", "409066002", "423100009", "406207000"),
            composition.getSection().stream().map(s -> s.getCode().getCodingFirstRep().getCode()).toList());
        for (Composition.SectionComponent section : composition.getSection()) {
            assertTrue(section.hasText() && section.hasTitle(), section.getTitle());
            assertTrue(section.hasEntry() != section.hasEmptyReason(), section.getTitle() + ": entry or emptyReason");
        }
        Composition.SectionComponent results = composition.getSection().get(4);
        assertEquals(4, results.getEntry().size(), "no abnormality, body measures, comments, appointment");
        assertEquals("722448004", results.getSectionFirstRep().getCode().getCodingFirstRep().getCode());
        assertEquals(1, results.getSectionFirstRep().getEntry().size(), "immunization status");

        Encounter encounter = only(bundle, Encounter.class);
        assertEquals("401140000", encounter.getTypeFirstRep().getCodingFirstRep().getCode());
        assertTrue(encounter.hasPeriod() && encounter.hasServiceProvider() && encounter.hasParticipant());

        Practitioner practitioner = only(bundle, Practitioner.class);
        assertEquals("https://gematik.de/fhir/sid/telematik-id", practitioner.getIdentifierFirstRep().getSystem());
        assertTrue(practitioner.getNameFirstRep().hasFamily() && practitioner.getNameFirstRep().hasGiven());
        assertTrue(practitioner.getQualificationFirstRep().getCode().getCodingFirstRep().hasVersion());
        Organization organization = only(bundle, Organization.class);
        assertTrue(organization.hasName() && organization.getAddressFirstRep().hasCity() && organization.getAddressFirstRep().hasCountry());

        DiagnosticReport report = only(bundle, DiagnosticReport.class);
        assertEquals(KBV + "KBV_PR_MIO_CMR_Diagnostic_Report_U7_U9_Body_Measures|1.0.1", report.getMeta().getProfile().getFirst().getValue());
        assertEquals(3, report.getResult().size(), "height, weight, BMI");
        for (Observation observation : resources(bundle, Observation.class)) {
            assertTrue(observation.hasValue() && observation.hasEffectiveDateTimeType() && observation.hasEncounter(),
                observation.getMeta().getProfile().getFirst().getValue());
            assertTrue(observation.getCode().getCoding().stream().allMatch(c -> c.hasSystem() && c.hasVersion() && c.hasDisplay()));
        }
        assertTrue(resources(bundle, Observation.class).stream().noneMatch(o -> o.getCode().getCoding().stream()
            .anyMatch(c -> "363812007".equals(c.getCode()))), "no head circumference for the U7");
    }

    private Set<String> igFormatCodes(String ig) throws Exception {
        try (InputStream is = getClass().getClassLoader().getResourceAsStream("ig-schema/ig-" + ig + ".json")) {
            assertNotNull(is, "IG " + ig);
            Set<String> codes = new java.util.HashSet<>();
            for (JsonNode element : new ObjectMapper().readTree(is).path("elements")) {
                for (JsonNode metadata : element.path("metadata")) {
                    if ("documentEntry.formatCode".equals(metadata.path("name").asText())) {
                        codes.add(metadata.path("value").path("code").asText());
                    }
                }
            }
            return codes;
        }
    }

    private Path example(String name) throws Exception {
        return examples().stream().filter(p -> p.getFileName().toString().equals(name)).findFirst().orElseThrow();
    }

    private static <T extends Resource> List<T> resources(Bundle bundle, Class<T> type) {
        return bundle.getEntry().stream().map(Bundle.BundleEntryComponent::getResource)
            .filter(type::isInstance).map(type::cast).toList();
    }

    private static <T extends Resource> T only(Bundle bundle, Class<T> type) {
        List<T> list = resources(bundle, type);
        assertEquals(1, list.size(), "expected exactly one " + type.getSimpleName());
        return list.getFirst();
    }
}
