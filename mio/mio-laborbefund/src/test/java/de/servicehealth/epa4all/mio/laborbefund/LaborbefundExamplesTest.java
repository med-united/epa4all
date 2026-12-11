package de.servicehealth.epa4all.mio.laborbefund;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.servicehealth.epa4all.mio.AbstractMioExampleTest;
import org.hl7.fhir.r4.model.Attachment;
import org.hl7.fhir.r4.model.Base;
import org.hl7.fhir.r4.model.Bundle;
import org.hl7.fhir.r4.model.Composition;
import org.hl7.fhir.r4.model.DiagnosticReport;
import org.hl7.fhir.r4.model.Extension;
import org.hl7.fhir.r4.model.Observation;
import org.hl7.fhir.r4.model.Patient;
import org.hl7.fhir.r4.model.Property;
import org.hl7.fhir.r4.model.Provenance;
import org.hl7.fhir.r4.model.Quantity;
import org.hl7.fhir.r4.model.Reference;
import org.hl7.fhir.r4.model.Resource;
import org.hl7.fhir.r4.model.Specimen;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Examples of the MIO Laborbefund (gematik de.gematik.mio.lab 1.0.0): HAPI strict parse and the structural rules of the
 * profiles the Object Page relies on (mio/mio-laborbefund/SPEC.md, chapters 3 and 6).
 */
class LaborbefundExamplesTest extends AbstractMioExampleTest {

    private static final String LAB = "https://gematik.de/fhir/mio-lab/StructureDefinition/";
    private static final String STUDY = LAB + "mio-lab-observation-laboratory-study";
    private static final String GROUP = LAB + "mio-lab-observation-laboratory-study-group";
    private static final String TEST_PROFILE = "https://gematik.de/fhir/ti/StructureDefinition/test-profile-laboratory-extension";
    private static final String ALTERNATIVE = "https://gematik.de/fhir/ti/StructureDefinition/alternative-result-laboratory-extension";
    private static final String TEST_KVNR = "X110485291";

    @Override
    protected String mioId() {
        return "laborbefund";
    }

    @Override
    protected List<String> igNames() {
        return List.of("laboratory_V_1_0");
    }

    @Override
    protected String uploadContentType() {
        return "application/fhir+xml";
    }

    @Override
    protected String bundleProfilePrefix() {
        return LAB + "mio-lab-bundle";
    }

    @Test
    void fullMinimalUrineAndCreatedByUi() throws Exception {
        Set<String> names = examples().stream().map(p -> p.getFileName().toString()).collect(Collectors.toSet());
        assertEquals(Set.of("laborbefund-full.xml", "laborbefund-minimal.xml", "laborbefund-urine.xml",
            "laborbefund-created-by-ui.xml"), names);
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void everyExampleBelongsToTheTestPatient(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        Patient patient = only(bundle, Patient.class);
        assertTrue(patient.getIdentifier().stream().anyMatch(i -> TEST_KVNR.equals(i.getValue())
                && "http://fhir.de/sid/gkv/kvid-10".equals(i.getSystem())),
            example.getFileName() + " must use the test KVNR " + TEST_KVNR);
        assertTrue(bundle.hasIdentifier() && bundle.hasTimestamp(), "Bundle.identifier and timestamp are 1..1");
    }

    /** Composition first, type Laborbericht, one section with the DiagnosticReport, same identifier on both. */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void compositionReferencesTheDiagnosticReport(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        assertTrue(bundle.getEntryFirstRep().getResource() instanceof Composition, "A FHIR document starts with its Composition");
        Composition composition = only(bundle, Composition.class);
        DiagnosticReport report = only(bundle, DiagnosticReport.class);
        assertTrue(composition.getType().getCoding().stream().anyMatch(c -> "http://loinc.org".equals(c.getSystem())
            && "11502-2".equals(c.getCode())), "Composition.type LOINC 11502-2");
        assertEquals(Composition.CompositionStatus.FINAL, composition.getStatus());
        assertEquals(1, composition.getSection().size(), "one section Laborgesamtbefund");
        Composition.SectionComponent section = composition.getSectionFirstRep();
        assertEquals(1, section.getEntry().size());
        assertTrue(resolve(bundle, section.getEntryFirstRep()) instanceof DiagnosticReport, "section entry → DiagnosticReport");
        assertTrue(section.hasText(), "section narrative");
        assertEquals(composition.getIdentifier().getValue(), report.getIdentifierFirstRep().getValue(),
            "Composition.identifier = DiagnosticReport.identifier (overall lab report)");
        assertFalse(composition.getAttester().isEmpty(), "legal attester");
    }

    /** Every reference of every resource resolves inside the Bundle (fullUrl or Type/id). */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void everyReferenceResolves(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        for (Bundle.BundleEntryComponent entry : bundle.getEntry()) {
            for (Reference reference : references(entry.getResource())) {
                if (reference.hasReference()) {
                    assertNotNull(resolve(bundle, reference), example.getFileName() + ": " + entry.getFullUrl() + " → "
                        + reference.getReference());
                }
            }
        }
    }

    /** DiagnosticReport.result → groups, group.hasMember → results; every result is member of exactly one group. */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void resultsAreGrouped(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        DiagnosticReport report = only(bundle, DiagnosticReport.class);
        assertFalse(report.getResult().isEmpty(), "DiagnosticReport.result");
        Set<Resource> members = new HashSet<>();
        int count = 0;
        for (Reference result : report.getResult()) {
            Observation group = (Observation) resolve(bundle, result);
            assertEquals(GROUP, profile(group), "DiagnosticReport.result references groups");
            assertFalse(group.getHasMember().isEmpty(), "a group has members");
            for (Reference member : group.getHasMember()) {
                Observation study = (Observation) resolve(bundle, member);
                assertEquals(STUDY, profile(study));
                members.add(study);
                count++;
            }
        }
        assertEquals(count, members.size(), "no result in two groups");
        List<Observation> studies = observations(bundle, STUDY);
        assertEquals(studies.size(), members.size(), "every result is member of a group");
    }

    /** Results: LOINC code, test profile, value or reason, effective time, specimen, UCUM quantities. */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void resultsCarryCodeValueAndSpecimen(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        for (Observation study : observations(bundle, STUDY)) {
            String id = example.getFileName() + " " + study.getIdElement().getIdPart();
            assertTrue(study.getCode().getCoding().stream().anyMatch(c -> "http://loinc.org".equals(c.getSystem())), id + " LOINC");
            if (!example.getFileName().toString().equals("laborbefund-full.xml")) {
                assertNotNull(study.getExtensionByUrl(TEST_PROFILE), id + " test profile (0..1, always set by this module)");
            }
            assertTrue(study.hasValue() || study.hasDataAbsentReason(), id + " value[x] or dataAbsentReason");
            assertTrue(study.hasEffectiveDateTimeType(), id + " effectiveDateTime");
            assertTrue(resolve(bundle, study.getSpecimen()) instanceof Specimen, id + " specimen");
            if (study.hasValueQuantity()) {
                assertUcum(study.getValueQuantity(), id);
            }
            study.getReferenceRange().forEach(r -> {
                if (r.hasLow()) {
                    assertUcum(r.getLow(), id + " low");
                }
                if (r.hasHigh()) {
                    assertUcum(r.getHigh(), id + " high");
                }
            });
            Extension alternative = study.getExtensionByUrl(ALTERNATIVE);
            if (alternative != null) {
                assertNotNull(alternative.getExtensionByUrl("code"), id + " alternative code");
                assertNotNull(alternative.getExtensionByUrl("value"), id + " alternative value");
            }
        }
    }

    /** presentedForm 1..1: a real PDF, not a placeholder. */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void reportCarriesAPdf(Path example) throws Exception {
        DiagnosticReport report = only(parseBundle(example), DiagnosticReport.class);
        assertEquals(1, report.getPresentedForm().size());
        Attachment pdf = report.getPresentedFormFirstRep();
        assertEquals("application/pdf", pdf.getContentType());
        assertTrue(pdf.getData().length > 500, "PDF size");
        String text = new String(pdf.getData(), StandardCharsets.ISO_8859_1);
        assertTrue(text.startsWith("%PDF-1.") && text.trim().endsWith("%%EOF"), "PDF header and trailer");
        assertTrue(text.contains("(Laborbefund) Tj"), "PDF text");
        assertTrue(pdf.hasTitle() && pdf.hasCreation(), "title and creation");
    }

    /** Provenance (Freigabe) of every result in the examples built by this module and the create mode. */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void provenanceTargetsTheResults(Path example) throws Exception {
        if (example.getFileName().toString().equals("laborbefund-full.xml")) {
            return; // official IG example, kept as published
        }
        Bundle bundle = parseBundle(example);
        Provenance provenance = only(bundle, Provenance.class);
        Set<Resource> targets = provenance.getTarget().stream().map(r -> resolve(bundle, r)).collect(Collectors.toSet());
        assertEquals(new HashSet<>(observations(bundle, STUDY)), targets);
    }

    @Test
    void fullExampleIsTheOfficialIgExample() throws Exception {
        Bundle bundle = parseBundle(example("laborbefund-full.xml"));
        assertEquals(4, observations(bundle, GROUP).size(), "four groups");
        assertEquals(28, observations(bundle, STUDY).size(), "28 results");
        assertEquals(2, resources(bundle, Specimen.class).size());
        assertEquals(3, resources(bundle, org.hl7.fhir.r4.model.Condition.class).size(), "diagnoses of the order");
        assertTrue(only(bundle, DiagnosticReport.class).hasConclusion());
    }

    @Test
    void urineExampleIsPreliminaryWithQualitativeResults() throws Exception {
        Bundle bundle = parseBundle(example("laborbefund-urine.xml"));
        assertEquals(DiagnosticReport.DiagnosticReportStatus.PRELIMINARY, only(bundle, DiagnosticReport.class).getStatus());
        assertTrue(observations(bundle, STUDY).stream().anyMatch(Observation::hasValueCodeableConcept), "qualitative result");
        assertTrue(observations(bundle, STUDY).stream().anyMatch(o -> o.hasValueQuantity() && o.getValueQuantity().hasComparator()),
            "comparator");
    }

    /** Catalog of prioritized analyses (model/terminology.json, tools/generate_terminology.py). */
    @Test
    void terminologyHasTheCatalog() throws Exception {
        JsonNode terminology;
        try (InputStream is = getClass().getClassLoader().getResourceAsStream("terminology.json")) {
            terminology = is != null ? new ObjectMapper().readTree(is) : new ObjectMapper().readTree(
                Path.of("src/main/ui5/medunited/mio/laborbefund/model/terminology.json").toFile());
        }
        assertEquals(15, terminology.path("groups").size(), "15 groups");
        assertEquals(124, terminology.path("analyses").size(), "124 analyses");
        Set<String> keys = new HashSet<>();
        Set<String> groups = new HashSet<>();
        terminology.path("groups").forEach(g -> groups.add(g.path("code").asText()));
        Set<String> specimenTypes = new HashSet<>();
        terminology.path("specimenTypes").forEach(s -> specimenTypes.add(s.path("code").asText()));
        for (JsonNode analysis : terminology.path("analyses")) {
            assertTrue(keys.add(analysis.path("key").asText()), "unique key " + analysis.path("key").asText());
            assertTrue(groups.contains(analysis.path("group").asText()), analysis.path("key").asText());
            assertTrue(specimenTypes.contains(analysis.path("specimenType").asText()), analysis.path("key").asText());
        }
    }

    // ---- helpers ----

    private static void assertUcum(Quantity quantity, String id) {
        assertEquals("http://unitsofmeasure.org", quantity.getSystem(), id + " UCUM");
        assertTrue(quantity.hasCode(), id + " unit code");
    }

    private Path example(String name) throws Exception {
        return examples().stream().filter(p -> p.getFileName().toString().equals(name)).findFirst().orElseThrow();
    }

    private static String profile(Resource resource) {
        return resource.getMeta().getProfile().getFirst().getValue().split("\\|")[0];
    }

    private static List<Observation> observations(Bundle bundle, String profile) {
        return resources(bundle, Observation.class).stream().filter(o -> profile.equals(profile(o))).toList();
    }

    private static Resource resolve(Bundle bundle, Reference reference) {
        String target = reference.getReference();
        for (Bundle.BundleEntryComponent entry : bundle.getEntry()) {
            Resource resource = entry.getResource();
            if (target.equals(entry.getFullUrl())
                || target.equals(resource.fhirType() + "/" + resource.getIdElement().getIdPart())) {
                return resource;
            }
        }
        return null;
    }

    /** all references of a resource, recursively (HAPI element model) */
    private static List<Reference> references(Base base) {
        List<Reference> result = new ArrayList<>();
        for (Property property : base.children()) {
            for (Base value : property.getValues()) {
                if (value instanceof Reference reference) {
                    result.add(reference);
                }
                if (!(value instanceof Resource)) {
                    result.addAll(references(value));
                }
            }
        }
        return result;
    }

    private static <T extends Resource> List<T> resources(Bundle bundle, Class<T> type) {
        return bundle.getEntry().stream().map(Bundle.BundleEntryComponent::getResource).filter(type::isInstance).map(type::cast)
            .toList();
    }

    private static <T extends Resource> T only(Bundle bundle, Class<T> type) {
        List<T> list = resources(bundle, type);
        assertEquals(1, list.size(), "expected exactly one " + type.getSimpleName());
        return list.getFirst();
    }
}
