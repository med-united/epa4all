package de.servicehealth.epa4all.mio.diga;

import de.servicehealth.epa4all.mio.AbstractMioExampleTest;
import org.hl7.fhir.r4.model.Bundle;
import org.hl7.fhir.r4.model.Composition;
import org.hl7.fhir.r4.model.Device;
import org.hl7.fhir.r4.model.Observation;
import org.hl7.fhir.r4.model.Patient;
import org.hl7.fhir.r4.model.Provenance;
import org.hl7.fhir.r4.model.Reference;
import org.hl7.fhir.r4.model.Resource;
import org.hl7.fhir.r4.model.ResourceType;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DigaExamplesTest extends AbstractMioExampleTest {

    private static final String KBV = "https://fhir.kbv.de/StructureDefinition/";
    private static final String TEST_KVNR = "X110485291";
    private static final String DEVICE_DIGA = KBV + "KBV_PR_MIO_DIGA_Device_DIGA";
    private static final String VITAL_SIGNS_SECTION = "1184593002";

    @Override
    protected String mioId() {
        return "diga";
    }

    @Override
    protected List<String> igNames() {
        return List.of("diga_V_1_1");
    }

    @Override
    protected String uploadContentType() {
        return "application/fhir+xml";
    }

    @Override
    protected String bundleProfilePrefix() {
        return KBV + "KBV_PR_MIO_DIGA_Bundle";
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void everyExampleBelongsToTheTestPatient(Path example) throws Exception {
        Patient patient = only(parseBundle(example), Patient.class);
        assertTrue(patient.getIdentifier().stream().anyMatch(i -> TEST_KVNR.equals(i.getValue())),
            example.getFileName() + " must use the test KVNR " + TEST_KVNR);
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void compositionIsFirstEntryAndAuthoredByTheDiga(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        Resource first = bundle.getEntryFirstRep().getResource();
        assertTrue(first instanceof Composition, "A FHIR document starts with its Composition");
        Composition composition = (Composition) first;
        assertTrue(composition.getMeta().getProfile().getFirst().getValue().startsWith(KBV + "KBV_PR_MIO_DIGA_Composition"));
        assertTrue(composition.hasExtension(KBV + "KBV_EX_MIO_DIGA_Betrachtungszeitraum"), "Betrachtungszeitraum");
        Resource author = resolve(bundle, composition.getAuthorFirstRep());
        assertTrue(author instanceof Device && profile(author).startsWith(DEVICE_DIGA), "author is the Device_DIGA");
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void everyReferenceResolvesInTheBundle(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        Set<String> fullUrls = bundle.getEntry().stream().map(Bundle.BundleEntryComponent::getFullUrl).collect(Collectors.toSet());
        List<String> dangling = new ArrayList<>();
        for (Bundle.BundleEntryComponent entry : bundle.getEntry()) {
            FHIR.newTerser().getAllPopulatedChildElementsOfType(entry.getResource(), Reference.class).stream()
                .map(Reference::getReference)
                .filter(r -> r != null && r.startsWith("urn:uuid:") && !fullUrls.contains(r))
                .forEach(dangling::add);
        }
        assertTrue(dangling.isEmpty(), "dangling references: " + dangling);
    }

    /** Together, the examples fill every section of the Object Page. */
    @Test
    void examplesCoverEverySectionOfTheObjectPage() throws Exception {
        Set<ResourceType> types = EnumSet.noneOf(ResourceType.class);
        Set<String> profiles = new HashSet<>();
        for (Path example : examples()) {
            for (Bundle.BundleEntryComponent entry : parseBundle(example).getEntry()) {
                types.add(entry.getResource().getResourceType());
                profiles.add(profile(entry.getResource()).replaceAll("\\|.*", "").replace(KBV + "KBV_PR_MIO_DIGA_", ""));
            }
        }
        for (ResourceType type : List.of(ResourceType.QuestionnaireResponse, ResourceType.Procedure, ResourceType.Condition,
            ResourceType.AllergyIntolerance, ResourceType.MedicationStatement, ResourceType.MedicationAdministration,
            ResourceType.Goal, ResourceType.CarePlan, ResourceType.Appointment, ResourceType.Encounter,
            ResourceType.DocumentReference, ResourceType.Practitioner, ResourceType.Organization, ResourceType.Device)) {
            assertTrue(types.contains(type), "no example with " + type);
        }
        for (String profile : List.of("Observation_Body_Weight", "Observation_Heart_Rate", "Observation_Free",
            "Observation_Score_or_Assessment_by_Scale", "Observation_Functional_Assessment", "Observation_Nutrition_Intake",
            "Observation_Life_Style_Factor", "Observation_Environmental_Factor", "Observation_Diary_Entry", "Device_DIGA")) {
            assertTrue(profiles.contains(profile), "no example with " + profile);
        }
    }

    @Test
    void questionnaireExampleAnswersItsQuestionnaire() throws Exception {
        Bundle bundle = parseBundle(example("diga-questionnaire.xml"));
        org.hl7.fhir.r4.model.Questionnaire questionnaire = only(bundle, org.hl7.fhir.r4.model.Questionnaire.class);
        org.hl7.fhir.r4.model.QuestionnaireResponse response = only(bundle, org.hl7.fhir.r4.model.QuestionnaireResponse.class);
        assertEquals(questionnaire.getUrl(), response.getQuestionnaire().split("\\|")[0]);
        Set<String> linkIds = questionnaire.getItem().stream().map(i -> i.getLinkId()).collect(Collectors.toSet());
        assertFalse(response.getItem().isEmpty());
        response.getItem().forEach(i -> assertTrue(linkIds.contains(i.getLinkId()), "unknown linkId " + i.getLinkId()));
    }

    /** Output of the create mode (templates + XMLModel): every element the KBV profiles require. */
    @Test
    void createdExampleContainsAllRequiredElements() throws Exception {
        Bundle bundle = parseBundle(example("diga-created-by-ui.xml"));
        assertTrue(bundle.hasIdentifier() && bundle.hasTimestamp() && bundle.getMeta().hasLastUpdated());
        for (Bundle.BundleEntryComponent entry : bundle.getEntry()) {
            Resource resource = entry.getResource();
            assertTrue(resource.getMeta().hasVersionId() && resource.getMeta().hasLastUpdated() && resource.getMeta().hasProfile(),
                "meta of " + resource.getResourceType());
            assertTrue(entry.getFullUrl().startsWith("urn:uuid:"), "fullUrl " + entry.getFullUrl());
        }
        Composition composition = only(bundle, Composition.class);
        assertTrue(composition.hasDate() && "DiGA-Export".equals(composition.getTitle()));
        assertTrue(composition.getExtensionByUrl(KBV + "KBV_EX_MIO_DIGA_Betrachtungszeitraum").getValue() instanceof org.hl7.fhir.r4.model.Period);

        Device diga = resources(bundle, Device.class).stream().filter(d -> profile(d).startsWith(DEVICE_DIGA)).findFirst().orElseThrow();
        assertTrue(diga.getIdentifier().stream().anyMatch(i -> "DiGA-VE-ID".equals(i.getType().getText()) && i.hasValue()), "VE-ID");
        assertTrue(diga.getType().getCoding().stream().anyMatch(c -> "http://fhir.de/CodeSystem/ifa/pzn".equals(c.getSystem()) && c.hasCode()), "PZN");
        assertTrue(diga.getDeviceNameFirstRep().hasName() && diga.hasDefinition());

        org.hl7.fhir.r4.model.Practitioner practitioner = only(bundle, org.hl7.fhir.r4.model.Practitioner.class);
        assertEquals("https://gematik.de/fhir/sid/telematik-id", practitioner.getIdentifierFirstRep().getSystem());
        assertTrue(practitioner.getNameFirstRep().hasFamily() && practitioner.getNameFirstRep().hasGiven());
        List<org.hl7.fhir.r4.model.Organization> organizations = resources(bundle, org.hl7.fhir.r4.model.Organization.class);
        assertEquals(2, organizations.size(), "practice and DiGA manufacturer");
        org.hl7.fhir.r4.model.Organization practice = organizations.getFirst();
        assertEquals("https://gematik.de/fhir/sid/telematik-id", practice.getIdentifierFirstRep().getSystem());
        assertTrue(practice.hasName() && practice.getAddressFirstRep().hasCity() && practice.getAddressFirstRep().hasPostalCode());

        List<Observation> readings = resources(bundle, Observation.class);
        assertTrue(readings.size() >= 2, "readings");
        Composition.SectionComponent vitalSigns = composition.getSection().stream().flatMap(s -> s.getSection().stream())
            .filter(s -> VITAL_SIGNS_SECTION.equals(s.getCode().getCodingFirstRep().getCode())).findFirst().orElseThrow();
        assertEquals(readings.size(), vitalSigns.getEntry().size(), "every reading in the section Vitalzeichen und Körpermaße");
        for (Observation reading : readings) {
            assertTrue(profile(reading).startsWith(KBV + "KBV_PR_MIO_DIGA_Observation_"));
            assertTrue(reading.hasEffectiveDateTimeType() && reading.hasSubject() && reading.hasCategory());
            assertTrue(reading.hasValueQuantity() || reading.getComponent().stream().allMatch(Observation.ObservationComponentComponent::hasValueQuantity));
        }
        Provenance provenance = only(bundle, Provenance.class);
        assertEquals(readings.size(), provenance.getTarget().size(), "Provenance points at every reading");
        assertTrue(provenance.hasRecorded() && provenance.getAgentFirstRep().hasWho());
    }

    private Path example(String name) throws Exception {
        return examples().stream().filter(p -> p.getFileName().toString().equals(name)).findFirst().orElseThrow();
    }

    private static String profile(Resource resource) {
        return resource.getMeta().hasProfile() ? resource.getMeta().getProfile().getFirst().getValue() : "";
    }

    private static Resource resolve(Bundle bundle, Reference reference) {
        return bundle.getEntry().stream().filter(e -> e.getFullUrl().equals(reference.getReference()))
            .map(Bundle.BundleEntryComponent::getResource).findFirst().orElse(null);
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
