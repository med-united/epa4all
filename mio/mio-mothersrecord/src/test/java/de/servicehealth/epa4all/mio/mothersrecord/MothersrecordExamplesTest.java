package de.servicehealth.epa4all.mio.mothersrecord;

import de.servicehealth.epa4all.mio.AbstractMioExampleTest;
import org.hl7.fhir.r4.model.Bundle;
import org.hl7.fhir.r4.model.ClinicalImpression;
import org.hl7.fhir.r4.model.Composition;
import org.hl7.fhir.r4.model.Encounter;
import org.hl7.fhir.r4.model.Extension;
import org.hl7.fhir.r4.model.Observation;
import org.hl7.fhir.r4.model.Organization;
import org.hl7.fhir.r4.model.Patient;
import org.hl7.fhir.r4.model.Practitioner;
import org.hl7.fhir.r4.model.Reference;
import org.hl7.fhir.r4.model.Resource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class MothersrecordExamplesTest extends AbstractMioExampleTest {

    private static final String KBV = "https://fhir.kbv.de/StructureDefinition/";
    private static final String TEST_KVNR = "X110485291";
    private static final String SNOMED = "http://snomed.info/sct";

    @Override
    protected String mioId() {
        return "mothersrecord";
    }

    @Override
    protected List<String> igNames() {
        return List.of("mothersrecord_V_1_1_0", "mothersrecord");
    }

    @Override
    protected String uploadContentType() {
        return "application/fhir+xml";
    }

    @Override
    protected String bundleProfilePrefix() {
        return KBV + "KBV_PR_MIO_MR_Bundle";
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void everyExampleBelongsToTheTestPatient(Path example) throws Exception {
        Patient mother = only(parseBundle(example), "Patient_Mother", Patient.class);
        assertTrue(mother.getIdentifier().stream().anyMatch(i -> TEST_KVNR.equals(i.getValue())),
            example.getFileName() + " must use the test KVNR " + TEST_KVNR);
        assertEquals("1987-11-23", mother.getBirthDateElement().getValueAsString());
        assertTrue(mother.getName().stream().anyMatch(n -> "Musterfrau-Test".equals(n.getFamily())
            && "Erika".equals(n.getGivenAsSingleString())));
    }

    /** Composition first; Bundle and every resource carry the same profile version (1.0.0 or 1.1.0). */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void compositionIsFirstEntryAndVersionsAreConsistent(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        Resource first = bundle.getEntryFirstRep().getResource();
        assertTrue(first instanceof Composition, "A FHIR document starts with its Composition");
        assertTrue(profile(first).startsWith(KBV + "KBV_PR_MIO_MR_Composition|"));
        String version = profile(bundle).substring(profile(bundle).indexOf('|') + 1);
        assertTrue(Set.of("1.0.0", "1.1.0").contains(version), version);
        for (Bundle.BundleEntryComponent entry : bundle.getEntry()) {
            assertTrue(profile(entry.getResource()).startsWith(KBV + "KBV_PR_MIO_MR_"), entry.getFullUrl());
            assertTrue(profile(entry.getResource()).endsWith("|" + version), entry.getFullUrl() + ": " + profile(entry.getResource()));
        }
        assertEquals("736377005", ((Composition) first).getType().getCodingFirstRep().getCode());
        assertTrue(((Composition) first).hasExtension(KBV + "KBV_EX_MIO_MR_Comments"), "Hinweise (min 1)");
    }

    /** Every reference resolves within the Bundle and every resource is reachable from the Composition. */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void referencesResolveInTheBundle(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        Set<String> fullUrls = bundle.getEntry().stream().map(Bundle.BundleEntryComponent::getFullUrl).collect(Collectors.toSet());
        Set<String> referenced = new HashSet<>();
        for (Bundle.BundleEntryComponent entry : bundle.getEntry()) {
            FHIR.newTerser().getAllPopulatedChildElementsOfType(entry.getResource(), Reference.class).forEach(r -> {
                if (r.hasReference()) {
                    assertTrue(fullUrls.contains(r.getReference()), example.getFileName() + ": dangling " + r.getReference());
                    referenced.add(r.getReference());
                }
            });
        }
        bundle.getEntry().stream().skip(1).forEach(e ->
            assertTrue(referenced.contains(e.getFullUrl()), example.getFileName() + ": unreferenced " + e.getFullUrl()));
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void snomedCodingsCarryTheVersionOfThePackage(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        String version = profile(bundle).endsWith("|1.0.0") ? "20200731" : "20210731";
        Files.readAllLines(example).stream().filter(l -> l.contains("snomed.info/sct/900000000000207008/version/"))
            .forEach(l -> assertTrue(l.contains("/version/" + version), example.getFileName() + ": " + l.trim()));
    }

    /** The full example fills every section of the Object Page. */
    @Test
    void fullExampleFillsEverySectionOfTheObjectPage() throws Exception {
        Bundle bundle = parseBundle(example("mothersrecord-v110-full.xml"));
        Composition composition = (Composition) bundle.getEntryFirstRep().getResource();
        Set<String> titles = titles(composition.getSection()).collect(Collectors.toSet());
        for (String title : List.of("Termine", "Terminbestimmung", "Anamnese und allgemeine Befunde", "Besondere Befunde",
            "Beratung der Schwangeren", "Anti-D-Prophylaxe", "Laboruntersuchungen und Rötelnschutz", "Gravidogramm",
            "Ultraschall", "Cardiotokografie", "Abschluss-Untersuchung/Epikrise", "Stationäre Behandlung", "Apgar-Score",
            "Erste Untersuchung nach Entbindung (Wochenbett)", "Zweite Untersuchung nach Entbindung")) {
            assertTrue(titles.contains(title), "section " + title);
        }
        assertEquals(1, resources(bundle, "Patient_Child", Patient.class).size());
        assertEquals(1, resources(bundle, "Observation_Calculated_Delivery_Date", Observation.class).size());
        assertEquals("2", only(bundle, "Observation_Gravida", Observation.class).getValueQuantity().getValue().toPlainString());
    }

    @Test
    void birthExampleDescribesTwins() throws Exception {
        Bundle bundle = parseBundle(example("mothersrecord-v110-birth.xml"));
        assertEquals(2, resources(bundle, "Patient_Child", Patient.class).size());
    }

    @Test
    void version100ExamplesUseTheirSectionTitles() throws Exception {
        Bundle chart = parseBundle(example("mothersrecord-v100-chart.xml"));
        assertTrue(profile(chart).endsWith("|1.0.0"));
        assertEquals(1, resources(chart, "ClinicalImpression_Pregnancy_Chart_Entry", ClinicalImpression.class).size());
        Bundle laboratory = parseBundle(example("mothersrecord-v100-laboratory.xml"));
        assertTrue(titles(((Composition) laboratory.getEntryFirstRep().getResource()).getSection())
            .anyMatch("Laboruntersuchung"::equals));
    }

    /** Output of the create mode (templates + XMLModel): every element the KBV 1.1.0 profiles require. */
    @Test
    void createdExampleContainsAllRequiredElements() throws Exception {
        Bundle bundle = parseBundle(example("mothersrecord-created-by-ui.xml"));
        assertTrue(profile(bundle).endsWith("|1.1.0"));
        assertTrue(bundle.hasIdentifier() && bundle.hasTimestamp());
        Composition composition = (Composition) bundle.getEntryFirstRep().getResource();
        assertTrue(composition.hasAuthor() && composition.hasDate() && composition.hasEncounter() && composition.hasSubject());
        assertEquals("Mutterpasseintrag", composition.getTitle());
        Extension comments = composition.getExtensionByUrl(KBV + "KBV_EX_MIO_MR_Comments");
        assertEquals(3, comments.getExtension().size(), "hinweiseSchwangere, hinweiseMutter, aufbewahrungshinweis");

        Patient mother = only(bundle, "Patient_Mother", Patient.class);
        assertTrue(mother.getAddressFirstRep().hasCity() && mother.getAddressFirstRep().hasCountry());
        assertNotNull(mother.getNameFirstRep().getFamilyElement().getExtensionByUrl("http://hl7.org/fhir/StructureDefinition/humanname-own-name"));

        Practitioner practitioner = only(bundle, "Practitioner", Practitioner.class);
        assertFalse(practitioner.getIdentifier().isEmpty(), "EFN or Hebammen-IK");
        assertTrue(practitioner.getIdentifier().stream().allMatch(i -> Set.of("http://fhir.de/NamingSystem/bundesaerztekammer/efn",
            "http://fhir.de/NamingSystem/arge-ik/iknr", "https://fhir.kbv.de/NamingSystem/KBV_NS_Base_ANR").contains(i.getSystem())),
            "closed slicing: no Telematik-ID");
        assertTrue(practitioner.getNameFirstRep().hasFamily() && practitioner.getNameFirstRep().hasGiven());
        Organization organization = only(bundle, "Organization", Organization.class);
        assertTrue(organization.hasName() && organization.getAddressFirstRep().hasCity()
            && organization.getAddressFirstRep().hasPostalCode() && organization.getAddressFirstRep().hasCountry());
        assertTrue(organization.getAddressFirstRep().getLine().getFirst()
            .hasExtension("http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-streetName"), "street name (min 1)");

        Encounter encounter = only(bundle, "Encounter_General", Encounter.class);
        ClinicalImpression chartEntry = only(bundle, "ClinicalImpression_Pregnancy_Chart_Entry", ClinicalImpression.class);
        String date = chartEntry.getEffectiveDateTimeType().getValueAsString();
        assertEquals(date, encounter.getPeriod().getStartElement().getValueAsString());
        Extension week = chartEntry.getEffectiveDateTimeType().getExtensionByUrl(KBV + "KBV_EX_MIO_MR_Pregnancy_Week_And_Day")
            .getExtensionByUrl("schwangerschaftszeitpunkt");
        assertNotNull(week.getExtensionByUrl("schwangerschaftswoche"));
        assertNotNull(week.getExtensionByUrl("ergaenzendeTage"));
        assertEquals(SNOMED, chartEntry.getCode().getCodingFirstRep().getSystem());
        assertEquals("Gravidogrameintrag", chartEntry.getInvestigationFirstRep().getCode().getText());

        List<Observation> findings = bundle.getEntry().stream().map(Bundle.BundleEntryComponent::getResource)
            .filter(Observation.class::isInstance).map(Observation.class::cast).toList();
        assertFalse(findings.isEmpty());
        assertEquals(findings.size(), chartEntry.getInvestigationFirstRep().getItem().size(), "every finding is an investigation item");
        for (Observation finding : findings) {
            assertTrue(finding.hasValue() || finding.getComponent().size() == 2, profile(finding));
            assertTrue(finding.hasEncounter() && finding.hasPerformer() && finding.hasSubject());
            assertEquals(date, finding.getEffectiveDateTimeType().getValueAsString());
        }
        assertEquals(composition.getSection().stream().filter(s -> "Untersuchungen".equals(s.getTitle())).findFirst().orElseThrow()
            .getSectionFirstRep().getEntryFirstRep().getReference(), bundle.getEntry().stream()
            .filter(e -> e.getResource() == chartEntry).findFirst().orElseThrow().getFullUrl());
    }

    private Path example(String name) throws Exception {
        return examples().stream().filter(p -> p.getFileName().toString().equals(name)).findFirst().orElseThrow();
    }

    private static String profile(Resource resource) {
        return resource.getMeta().getProfile().getFirst().getValue();
    }

    private static Stream<String> titles(List<Composition.SectionComponent> sections) {
        return sections.stream().flatMap(s -> Stream.concat(Stream.of(s.getTitle()), titles(s.getSection())));
    }

    /** resources whose profile is KBV_PR_MIO_MR_<name> */
    private static <T extends Resource> List<T> resources(Bundle bundle, String name, Class<T> type) {
        return bundle.getEntry().stream().map(Bundle.BundleEntryComponent::getResource)
            .filter(r -> profile(r).startsWith(KBV + "KBV_PR_MIO_MR_" + name + "|"))
            .map(type::cast).toList();
    }

    private static <T extends Resource> T only(Bundle bundle, String name, Class<T> type) {
        List<T> list = resources(bundle, name, type);
        assertEquals(1, list.size(), "expected exactly one " + name);
        return list.getFirst();
    }
}
