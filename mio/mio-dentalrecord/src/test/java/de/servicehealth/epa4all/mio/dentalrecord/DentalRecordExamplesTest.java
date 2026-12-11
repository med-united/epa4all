package de.servicehealth.epa4all.mio.dentalrecord;

import de.servicehealth.epa4all.mio.AbstractMioExampleTest;
import org.hl7.fhir.r4.model.Address;
import org.hl7.fhir.r4.model.Bundle;
import org.hl7.fhir.r4.model.Composition;
import org.hl7.fhir.r4.model.Observation;
import org.hl7.fhir.r4.model.Organization;
import org.hl7.fhir.r4.model.Patient;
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

/** Examples of the KBV MIO Zahnbonusheft (kbv.mio.zaeb 1.1.0) and the output of the create mode. */
class DentalRecordExamplesTest extends AbstractMioExampleTest {

    private static final String KBV = "https://fhir.kbv.de/StructureDefinition/";
    private static final String VERSION = "|1.1.0";
    private static final String CHECK_UP = KBV + "KBV_PR_MIO_ZAEB_Observation_Dental_Check_Up" + VERSION;
    private static final String GAPLESS = KBV + "KBV_PR_MIO_ZAEB_Observation_Gapless_Documentation" + VERSION;
    private static final String DISCLAIMER = KBV + "KBV_EX_MIO_ZAEB_Disclaimer";
    private static final String TEST_KVNR = "X110485291";
    private static final Set<String> CHECK_UP_CODES = Set.of("2115003", "63963009");
    private static final Set<String> ORGANIZATION_IDENTIFIER_SYSTEMS = Set.of(
        "http://fhir.de/NamingSystem/kzbv/kzvabrechnungsnummer", "https://gematik.de/fhir/sid/telematik-id",
        "https://fhir.kbv.de/NamingSystem/KBV_NS_Base_BSNR", "http://fhir.de/NamingSystem/arge-ik/iknr");

    @Override
    protected String mioId() {
        return "dentalrecord";
    }

    @Override
    protected List<String> igNames() {
        return List.of("dentalrecord");
    }

    @Override
    protected String uploadContentType() {
        return "application/fhir+xml";
    }

    @Override
    protected String bundleProfilePrefix() {
        return KBV + "KBV_PR_MIO_ZAEB_Bundle";
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void everyExampleBelongsToTheTestPatient(Path example) throws Exception {
        Patient patient = only(parseBundle(example), Patient.class);
        assertTrue(patient.getIdentifier().stream().anyMatch(i -> TEST_KVNR.equals(i.getValue())
                && "http://fhir.de/NamingSystem/gkv/kvid-10".equals(i.getSystem())),
            example.getFileName() + " must use the test KVNR " + TEST_KVNR);
    }

    /** Bundle constraints of KBV_PR_MIO_ZAEB_Bundle (TypeComposition, OneComposition, OneObservation, OneGaplessDocumentation) and entry 4..5. */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void bundleConstraintsOfTheProfile(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        assertEquals(KBV + "KBV_PR_MIO_ZAEB_Bundle" + VERSION, bundle.getMeta().getProfile().getFirst().getValue());
        assertFalse(bundle.getMeta().hasLastUpdated(), "Bundle.meta.lastUpdated is 0..0");
        assertTrue(bundle.hasIdentifier() && "urn:ietf:rfc:3986".equals(bundle.getIdentifier().getSystem()) && bundle.hasTimestamp());
        int entries = bundle.getEntry().size();
        assertTrue(entries >= 4 && entries <= 5, "entry 4..5, is " + entries);
        assertTrue(bundle.getEntry().stream().allMatch(e -> e.hasFullUrl() && e.hasResource()));
        Resource first = bundle.getEntryFirstRep().getResource();
        assertTrue(first instanceof Composition, "A FHIR document starts with its Composition");
        assertEquals(KBV + "KBV_PR_MIO_ZAEB_Composition" + VERSION, first.getMeta().getProfile().getFirst().getValue());
        List<Observation> observations = resources(bundle, Observation.class);
        assertTrue(observations.stream().filter(o -> profile(o).equals(CHECK_UP)).count() <= 1);
        assertTrue(observations.stream().filter(o -> profile(o).equals(GAPLESS)).count() <= 1);
        assertTrue(observations.stream().allMatch(o -> profile(o).equals(CHECK_UP) || profile(o).equals(GAPLESS)));
        assertFalse(observations.isEmpty(), "at least one Observation (entry min 4)");
    }

    /** Composition: fixed values, author is the Organization, the section references exactly the Observations. */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void compositionMatchesTheProfile(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        Composition composition = only(bundle, Composition.class);
        assertEquals(Composition.CompositionStatus.FINAL, composition.getStatus());
        assertEquals("371525003", composition.getType().getCodingFirstRep().getCode());
        assertEquals("http://snomed.info/sct/900000000000207008/version/20210131", composition.getType().getCodingFirstRep().getVersion());
        assertEquals("Bonushefteintrag", composition.getTitle());
        assertTrue(composition.hasDate());
        assertEquals(1, composition.getAuthor().size());
        assertEquals(fullUrl(bundle, only(bundle, Organization.class)), composition.getAuthorFirstRep().getReference());
        assertEquals(fullUrl(bundle, only(bundle, Patient.class)), composition.getSubject().getReference());
        assertEquals(1, composition.getSection().size());
        Set<String> referenced = composition.getSectionFirstRep().getEntry().stream().map(Reference::getReference).collect(Collectors.toSet());
        Set<String> observations = resources(bundle, Observation.class).stream().map(o -> fullUrl(bundle, o)).collect(Collectors.toSet());
        assertEquals(observations, referenced);
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void observationsMatchTheProfiles(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        String patient = fullUrl(bundle, only(bundle, Patient.class));
        for (Observation observation : resources(bundle, Observation.class)) {
            assertEquals(Observation.ObservationStatus.FINAL, observation.getStatus());
            assertEquals(patient, observation.getSubject().getReference());
            if (profile(observation).equals(CHECK_UP)) {
                assertEquals(1, observation.getCode().getCoding().size());
                var coding = observation.getCode().getCodingFirstRep();
                assertEquals("http://snomed.info/sct", coding.getSystem());
                assertTrue(coding.hasVersion() && coding.hasDisplay());
                assertTrue(CHECK_UP_CODES.contains(coding.getCode()), coding.getCode());
                assertTrue(coding.getDisplayElement().hasExtension(KBV + "KBV_EX_Base_Terminology_German"), "German display");
                assertTrue(observation.hasEffectiveDateTimeType() && observation.getEffectiveDateTimeType().getValueAsString().length() >= 8,
                    "effective: at least a day (constraint 'effective')");
                assertTrue(observation.getValueBooleanType().booleanValue(), "valueBoolean fixed true");
            } else {
                assertEquals(1, observation.getExtension().size());
                assertTrue(observation.hasExtension(DISCLAIMER));
                assertTrue(((StringType) observation.getExtensionByUrl(DISCLAIMER).getValue()).getValue().startsWith("Die Vertragsparteien"));
                assertFalse(observation.getCode().hasCoding());
                assertTrue(observation.getCode().getText().startsWith("Datum, seit dem eine lückenlose Dokumentation"));
                assertTrue(observation.hasValueDateTimeType());
                assertFalse(observation.hasEffective());
            }
        }
    }

    /** Patient and Organization: the elements the profiles require (and gender, which they forbid). */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void patientAndOrganizationMatchTheProfiles(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        Patient patient = only(bundle, Patient.class);
        assertFalse(patient.hasGender(), "Patient.gender is 0..0");
        assertEquals(1, patient.getName().size());
        assertTrue(patient.getNameFirstRep().hasFamily() && patient.getNameFirstRep().hasGiven() && patient.hasBirthDate());
        assertTrue(patient.getNameFirstRep().getFamilyElement().hasExtension("http://hl7.org/fhir/StructureDefinition/humanname-own-name"));
        assertEquals(1, patient.getAddress().size());
        Address address = patient.getAddressFirstRep();
        assertTrue(address.hasCity() && address.hasCountry() && address.getType() == Address.AddressType.BOTH);

        Organization organization = only(bundle, Organization.class);
        assertEquals(1, organization.getIdentifier().size(), "Organization.identifier 1..1");
        assertTrue(ORGANIZATION_IDENTIFIER_SYSTEMS.contains(organization.getIdentifierFirstRep().getSystem()));
        assertTrue(organization.getIdentifierFirstRep().getType().hasCoding());
        assertTrue(organization.hasName());
        assertEquals(1, organization.getAddress().size());
        Address practice = organization.getAddressFirstRep();
        assertTrue(practice.hasCity() && practice.hasPostalCode() && practice.hasCountry() && practice.hasLine());
        assertTrue(practice.getLine().stream().allMatch(l -> l.hasExtension("http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-streetName")),
            "line.extension:Strasse 1..1");
    }

    @Test
    void fullExampleFillsEverySectionOfTheObjectPage() throws Exception {
        Bundle bundle = parseBundle(example("dentalrecord-full.xml"));
        List<Observation> observations = resources(bundle, Observation.class);
        assertTrue(observations.stream().anyMatch(o -> profile(o).equals(CHECK_UP)), "section Vorsorgeuntersuchung");
        assertTrue(observations.stream().anyMatch(o -> profile(o).equals(GAPLESS)), "section Lückenlose Dokumentation");
    }

    @Test
    void variantsHaveOneObservationEach() throws Exception {
        assertEquals(CHECK_UP, profile(only(parseBundle(example("dentalrecord-checkup-minimal.xml")), Observation.class)));
        assertEquals(GAPLESS, profile(only(parseBundle(example("dentalrecord-gapless-only.xml")), Observation.class)));
    }

    /** Output of the create mode (templates + XMLModel): one check-up, author with the Telematik-ID of the SMC-B. */
    @Test
    void createdExampleContainsAllRequiredElements() throws Exception {
        Bundle bundle = parseBundle(example("dentalrecord-created-by-ui.xml"));
        Organization organization = only(bundle, Organization.class);
        assertEquals("https://gematik.de/fhir/sid/telematik-id", organization.getIdentifierFirstRep().getSystem());
        assertNotNull(organization.getIdentifierFirstRep().getValue());
        assertTrue(organization.getAddressFirstRep().getLine().getFirst()
            .hasExtension("http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-houseNumber"), "line split into street and number");
        Observation checkUp = only(bundle, Observation.class);
        assertEquals(CHECK_UP, profile(checkUp));
        assertEquals("63963009", checkUp.getCode().getCodingFirstRep().getCode(), "adult check-up preselected from the age");
        Patient patient = only(bundle, Patient.class);
        assertEquals("Musterfrau-Test", patient.getNameFirstRep().getFamily());
        assertEquals("D", patient.getAddressFirstRep().getCountry());
    }

    private Path example(String name) throws Exception {
        return examples().stream().filter(p -> p.getFileName().toString().equals(name)).findFirst().orElseThrow();
    }

    private static String profile(Resource resource) {
        return resource.getMeta().getProfile().getFirst().getValue();
    }

    private static String fullUrl(Bundle bundle, Resource resource) {
        return bundle.getEntry().stream().filter(e -> e.getResource() == resource).findFirst().orElseThrow().getFullUrl();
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
