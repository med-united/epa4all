package de.servicehealth.epa4all.mio.epka;

import de.servicehealth.epa4all.mio.AbstractMioExampleTest;
import org.hl7.fhir.r4.model.AllergyIntolerance;
import org.hl7.fhir.r4.model.Bundle;
import org.hl7.fhir.r4.model.Composition;
import org.hl7.fhir.r4.model.Condition;
import org.hl7.fhir.r4.model.Consent;
import org.hl7.fhir.r4.model.Medication;
import org.hl7.fhir.r4.model.MedicationStatement;
import org.hl7.fhir.r4.model.Observation;
import org.hl7.fhir.r4.model.Patient;
import org.hl7.fhir.r4.model.Practitioner;
import org.hl7.fhir.r4.model.PractitionerRole;
import org.hl7.fhir.r4.model.Reference;
import org.hl7.fhir.r4.model.Resource;
import org.hl7.fhir.r4.model.StringType;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class EpkaExamplesTest extends AbstractMioExampleTest {

    private static final String KBV = "https://fhir.kbv.de/StructureDefinition/";
    private static final String TEST_KVNR = "X110485291";
    private static final String BUNDLE_TYPE = "https://fhir.kbv.de/CodeSystem/KBV_CS_MIO_NFDxDPE_Bundle_Type";
    private static final Set<String> BUNDLE_TYPES = Set.of("NFD", "DPE_Gewebe_Organspendeerklaerung", "DPE_Patientenverfuegung",
        "DPE_Vorsorgevollmacht");

    @Override
    protected String mioId() {
        return "epka";
    }

    @Override
    protected List<String> igNames() {
        return List.of("epka_V_1_0");
    }

    @Override
    protected String uploadContentType() {
        return "application/fhir+xml";
    }

    @Override
    protected String bundleProfilePrefix() {
        return KBV + "KBV_PR_MIO_NFDxDPE_Bundle";
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void everyExampleBelongsToTheTestPatient(Path example) throws Exception {
        Patient patient = only(parseBundle(example), Patient.class);
        assertTrue(patient.getIdentifier().stream().anyMatch(i -> TEST_KVNR.equals(i.getValue())),
            example.getFileName() + " must use the test KVNR " + TEST_KVNR);
        assertTrue(patient.hasGender(), "Patient.gender is 1..1 in NFD and DPE");
    }

    /** Bundle constraints of KBV_PR_MIO_NFDxDPE_Bundle: one Composition (NFD or DPE), identifier type from the value set. */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void oneCompositionFirstAndBundleTypeFromValueSet(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        assertTrue(bundle.getEntryFirstRep().getResource() instanceof Composition, "A FHIR document starts with its Composition");
        Composition composition = only(bundle, Composition.class);
        String profile = profile(composition);
        boolean nfd = profile.startsWith(KBV + "KBV_PR_MIO_NFD_Composition_NFD|");
        assertTrue(nfd || profile.startsWith(KBV + "KBV_PR_MIO_DPE_Composition_DPE|"), profile);
        assertTrue(composition.getMeta().hasVersionId(), "Composition.meta.versionId is 1..1");
        assertEquals(BUNDLE_TYPE, bundle.getIdentifier().getType().getCodingFirstRep().getSystem());
        String type = bundle.getIdentifier().getType().getCodingFirstRep().getCode();
        assertTrue(BUNDLE_TYPES.contains(type), type);
        assertEquals(nfd, "NFD".equals(type), "identifier type NFD exactly for the NFD composition");
        assertTrue(bundle.hasTimestamp() && !bundle.getMeta().hasLastUpdated(), "timestamp 1..1, meta.lastUpdated 0..0");
    }

    /** Every section entry resolves to a Bundle entry and no section is empty (FHIR invariant cmp-2). */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void sectionsReferenceBundleEntries(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        Set<String> fullUrls = bundle.getEntry().stream().map(Bundle.BundleEntryComponent::getFullUrl).collect(Collectors.toSet());
        for (Composition.SectionComponent section : only(bundle, Composition.class).getSection()) {
            assertFalse(section.getEntry().isEmpty(), "section " + section.getTitle() + " has no entries");
            for (Reference reference : section.getEntry()) {
                assertTrue(fullUrls.contains(reference.getReference()), reference.getReference());
            }
        }
    }

    /** No resource carries a narrative (Resource.text is 0..0 in every profile of the package). */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void noNarrative(Path example) throws Exception {
        for (Bundle.BundleEntryComponent entry : parseBundle(example).getEntry()) {
            if (entry.getResource() instanceof org.hl7.fhir.r4.model.DomainResource resource) {
                assertFalse(resource.hasText(), entry.getFullUrl() + " has a narrative");
            }
        }
    }

    @Test
    void fullExampleFillsEverySectionOfTheObjectPage() throws Exception {
        Bundle bundle = parseBundle(example("epka-nfd-full.xml"));
        assertEquals(1, resources(bundle, Consent.class).size(), "section Einwilligung");
        assertEquals(4, conditions(bundle, "KBV_PR_MIO_NFD_Condition").size(), "section Diagnosen");
        assertEquals(2, resources(bundle, MedicationStatement.class).size(), "section Medikation");
        assertFalse(resources(bundle, AllergyIntolerance.class).isEmpty(), "section Allergien");
        assertFalse(conditions(bundle, "KBV_PR_MIO_NFD_Condition_Communication_Disorder").isEmpty(), "section Kommunikationsstoerung");
        assertFalse(resources(bundle, org.hl7.fhir.r4.model.Device.class).isEmpty(), "section Implantate");
        assertFalse(resources(bundle, org.hl7.fhir.r4.model.Procedure.class).isEmpty(), "section Prozeduren");
        assertEquals(2, observations(bundle, "KBV_PR_MIO_NFD_Observation_Pregnancy").size(), "section Schwangerschaft");
        assertEquals(1, observations(bundle, "KBV_PR_MIO_NFD_Observation_Note").size(), "section Hinweise");
        assertFalse(resources(bundle, PractitionerRole.class).isEmpty(), "section Beteiligte Personen");
    }

    @Test
    void minimalExampleHasConsentDiagnosesAndOneMedication() throws Exception {
        Bundle bundle = parseBundle(example("epka-nfd-minimal.xml"));
        assertEquals(1, resources(bundle, Consent.class).size());
        assertEquals(2, conditions(bundle, "KBV_PR_MIO_NFD_Condition").size());
        assertEquals(1, resources(bundle, MedicationStatement.class).size());
        assertTrue(resources(bundle, AllergyIntolerance.class).isEmpty());
        assertTrue(resources(bundle, Observation.class).isEmpty());
    }

    @Test
    void dpeExamplesHaveTwoConsentsAndUnknownAuthor() throws Exception {
        for (String name : List.of("epka-dpe-organspende.xml", "epka-dpe-vorsorgevollmacht.xml")) {
            Bundle bundle = parseBundle(example(name));
            Composition composition = only(bundle, Composition.class);
            assertEquals(2, composition.getSectionFirstRep().getEntry().size(), name + ": DPE section has 2..2 entries");
            assertEquals(2, resources(bundle, Consent.class).size(), name);
            assertTrue(composition.getAuthorFirstRep().hasExtension("http://hl7.org/fhir/StructureDefinition/data-absent-reason"), name);
        }
    }

    /** Output of the create mode (templates + XMLModel): every element the KBV profiles require. */
    @Test
    void createdExampleContainsAllRequiredElements() throws Exception {
        Bundle bundle = parseBundle(example("epka-nfd-created-by-ui.xml"));
        Composition composition = only(bundle, Composition.class);
        assertTrue(profile(composition).startsWith(KBV + "KBV_PR_MIO_NFD_Composition_NFD|"));
        assertTrue(composition.hasDate() && composition.hasAuthor() && "Notfalldatensatz".equals(composition.getTitle()));
        assertEquals("NFD", bundle.getIdentifier().getType().getCodingFirstRep().getCode());

        PractitionerRole role = only(bundle, PractitionerRole.class);
        assertEquals(composition.getAuthorFirstRep().getReference(), fullUrl(bundle, role));
        assertTrue(role.getOrganization().hasDisplay() && !role.getOrganization().hasReference(), "organization.display only");
        assertEquals("158965000", role.getCodeFirstRep().getCodingFirstRep().getCode());

        Practitioner practitioner = only(bundle, Practitioner.class);
        assertEquals("https://gematik.de/fhir/sid/telematik-id", practitioner.getIdentifierFirstRep().getSystem());
        assertTrue(practitioner.getNameFirstRep().hasFamily() && practitioner.getNameFirstRep().hasGiven());
        assertTrue(practitioner.getTelecomFirstRep().hasValue(), "telecom:telefon is 1..1");
        assertTrue(practitioner.getAddressFirstRep().hasCity() && practitioner.getAddressFirstRep().hasPostalCode());
        StringType line = practitioner.getAddressFirstRep().getLine().getFirst();
        assertTrue(line.hasExtension("http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-streetName")
            && line.hasExtension("http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-houseNumber"), "Strasse and Hausnummer 1..1");

        Patient patient = only(bundle, Patient.class);
        assertTrue(patient.getTelecomFirstRep().hasValue() && patient.hasGender() && patient.hasBirthDate());

        Consent consent = only(bundle, Consent.class);
        assertTrue(consent.hasDateTime() && consent.getSourceReference().hasDisplay());
        assertNotNull(consent.getSourceReference().getDisplayElement()
            .getExtensionByUrl(KBV + "KBV_EX_MIO_NFDxDPE_Consent_Description_File_Location"), "Ablageort 1..1");
        assertTrue(consent.getProvision().getActorFirstRep().getReference().hasDisplay());

        List<Condition> conditions = conditions(bundle, "KBV_PR_MIO_NFD_Condition");
        assertFalse(conditions.isEmpty());
        conditions.forEach(c -> assertTrue(c.getCode().hasText() && c.hasCategory()));
        List<AllergyIntolerance> allergies = resources(bundle, AllergyIntolerance.class);
        assertFalse(allergies.isEmpty());
        allergies.forEach(a -> assertTrue(a.getReactionFirstRep().getSubstance().hasText()
            && a.getReactionFirstRep().hasManifestation()));
        List<MedicationStatement> statements = resources(bundle, MedicationStatement.class);
        assertFalse(statements.isEmpty());
        for (MedicationStatement statement : statements) {
            Medication medication = (Medication) resolve(bundle, statement.getMedicationReference().getReference());
            assertEquals("http://fhir.de/CodeSystem/ifa/pzn", medication.getCode().getCodingFirstRep().getSystem());
            assertTrue(medication.getCode().getCodingFirstRep().hasCode() && medication.getCode().getCodingFirstRep().hasDisplay());
            assertTrue(statement.getDosageFirstRep().hasText()
                || statement.getDosageFirstRep().hasExtension("http://hl7.org/fhir/StructureDefinition/data-absent-reason"));
        }
    }

    private Path example(String name) throws Exception {
        return examples().stream().filter(p -> p.getFileName().toString().equals(name)).findFirst().orElseThrow();
    }

    private static String profile(Resource resource) {
        return resource.getMeta().getProfile().getFirst().getValue();
    }

    private static List<Condition> conditions(Bundle bundle, String profile) {
        return resources(bundle, Condition.class).stream().filter(c -> profile(c).startsWith(KBV + profile + "|")).toList();
    }

    private static List<Observation> observations(Bundle bundle, String profilePrefix) {
        return resources(bundle, Observation.class).stream().filter(o -> profile(o).startsWith(KBV + profilePrefix)).toList();
    }

    private static String fullUrl(Bundle bundle, Resource resource) {
        return bundle.getEntry().stream().filter(e -> e.getResource() == resource).findFirst().orElseThrow().getFullUrl();
    }

    private static Resource resolve(Bundle bundle, String reference) {
        return bundle.getEntry().stream().filter(e -> reference.equals(e.getFullUrl())).findFirst().orElseThrow().getResource();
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
