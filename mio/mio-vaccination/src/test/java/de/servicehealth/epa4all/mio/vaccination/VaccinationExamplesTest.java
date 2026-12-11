package de.servicehealth.epa4all.mio.vaccination;

import de.servicehealth.epa4all.mio.AbstractMioExampleTest;
import org.hl7.fhir.r4.model.Bundle;
import org.hl7.fhir.r4.model.Composition;
import org.hl7.fhir.r4.model.Immunization;
import org.hl7.fhir.r4.model.Patient;
import org.hl7.fhir.r4.model.Resource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class VaccinationExamplesTest extends AbstractMioExampleTest {

    private static final String KBV = "https://fhir.kbv.de/StructureDefinition/";
    private static final String TEST_KVNR = "X110485291";

    @Override
    protected String mioId() {
        return "vaccination";
    }

    @Override
    protected List<String> igNames() {
        return List.of("vaccination");
    }

    @Override
    protected String uploadContentType() {
        return "application/fhir+xml";
    }

    @Override
    protected String bundleProfilePrefix() {
        return KBV + "KBV_PR_MIO_Vaccination_Bundle_Entry";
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
    void compositionIsFirstEntryAndPrimeOrAddendum(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        Resource first = bundle.getEntryFirstRep().getResource();
        assertTrue(first instanceof Composition, "A FHIR document starts with its Composition");
        String profile = first.getMeta().getProfile().getFirst().getValue();
        assertTrue(profile.startsWith(KBV + "KBV_PR_MIO_Vaccination_Composition_Prime")
            || profile.startsWith(KBV + "KBV_PR_MIO_Vaccination_Composition_Addendum"), profile);
    }

    @Test
    void fullExampleFillsEverySectionOfTheObjectPage() throws Exception {
        Bundle bundle = parseBundle(example("vaccination-prime-full.xml"));
        assertFalse(resources(bundle, Immunization.class).isEmpty(), "section Impfungen");
        assertFalse(resources(bundle, org.hl7.fhir.r4.model.Observation.class).isEmpty(), "section Immunstatus");
        assertFalse(resources(bundle, org.hl7.fhir.r4.model.Condition.class).isEmpty(), "section Durchgemachte Erkrankungen");
        assertFalse(resources(bundle, org.hl7.fhir.r4.model.Practitioner.class).isEmpty(), "section Beteiligte");
    }

    @Test
    void addendumExampleUsesAddendumProfiles() throws Exception {
        Bundle bundle = parseBundle(example("vaccination-addendum.xml"));
        List<Immunization> immunizations = resources(bundle, Immunization.class);
        assertEquals(1, immunizations.size());
        assertTrue(immunizations.getFirst().getMeta().getProfile().getFirst().getValue()
            .startsWith(KBV + "KBV_PR_MIO_Vaccination_Record_Addendum"));
    }

    /** Output of the create mode (templates + XMLModel): every element the KBV profiles require. */
    @Test
    void createdExampleContainsAllRequiredElements() throws Exception {
        Bundle bundle = parseBundle(example("vaccination-created-by-ui.xml"));
        assertTrue(bundle.hasIdentifier() && bundle.hasTimestamp());
        Composition composition = only(bundle, Composition.class);
        assertTrue(composition.hasAuthor() && composition.hasDate() && composition.hasTitle());
        assertEquals("713404003", composition.getSectionFirstRep().getCode().getCodingFirstRep().getCode());

        org.hl7.fhir.r4.model.Practitioner practitioner = only(bundle, org.hl7.fhir.r4.model.Practitioner.class);
        assertTrue(practitioner.hasIdentifier() && practitioner.hasQualification());
        assertEquals("https://gematik.de/fhir/sid/telematik-id", practitioner.getIdentifierFirstRep().getSystem());
        assertTrue(practitioner.getNameFirstRep().hasFamily() && practitioner.getNameFirstRep().hasGiven());
        org.hl7.fhir.r4.model.Organization organization = only(bundle, org.hl7.fhir.r4.model.Organization.class);
        assertTrue(organization.hasName() && organization.getAddressFirstRep().hasCity()
            && organization.getAddressFirstRep().hasPostalCode() && organization.getAddressFirstRep().hasCountry());

        List<Immunization> immunizations = resources(bundle, Immunization.class);
        assertEquals(2, immunizations.size());
        for (Immunization immunization : immunizations) {
            assertTrue(immunization.getMeta().getProfile().getFirst().getValue().startsWith(KBV + "KBV_PR_MIO_Vaccination_Record_Prime"));
            assertTrue(immunization.hasExtension(KBV + "KBV_EX_MIO_Vaccination_Entry_Type"));
            assertTrue(immunization.hasExtension(KBV + "KBV_EX_MIO_Vaccination_Attester"));
            assertTrue(immunization.getVaccineCode().hasText());
            assertTrue(immunization.getVaccineCode().getCoding().stream().anyMatch(c -> "http://snomed.info/sct".equals(c.getSystem()) && c.hasVersion()));
            assertTrue(immunization.hasOccurrenceDateTimeType() && immunization.getPrimarySource());
            assertTrue(immunization.getManufacturer().hasDisplay() && immunization.hasLotNumber() && immunization.hasNote());
            assertTrue(immunization.getProtocolAppliedFirstRep().hasTargetDisease());
            assertTrue(immunization.getProtocolAppliedFirstRep().hasDoseNumberStringType());
            assertEquals(composition.getSectionFirstRep().getEntry().size(), immunizations.size());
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
