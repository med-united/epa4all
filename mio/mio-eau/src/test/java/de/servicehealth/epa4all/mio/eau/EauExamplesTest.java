package de.servicehealth.epa4all.mio.eau;

import de.servicehealth.epa4all.mio.AbstractMioExampleTest;
import org.hl7.fhir.r4.model.Address;
import org.hl7.fhir.r4.model.Bundle;
import org.hl7.fhir.r4.model.Coding;
import org.hl7.fhir.r4.model.Composition;
import org.hl7.fhir.r4.model.Condition;
import org.hl7.fhir.r4.model.Coverage;
import org.hl7.fhir.r4.model.Identifier;
import org.hl7.fhir.r4.model.Organization;
import org.hl7.fhir.r4.model.Patient;
import org.hl7.fhir.r4.model.Period;
import org.hl7.fhir.r4.model.Practitioner;
import org.hl7.fhir.r4.model.Reference;
import org.hl7.fhir.r4.model.Resource;
import org.hl7.fhir.r4.model.ServiceRequest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class EauExamplesTest extends AbstractMioExampleTest {

    private static final String KBV = "https://fhir.kbv.de/StructureDefinition/";
    private static final String TEST_KVNR = "X110485291";
    private static final String AU_TYPE = "https://fhir.kbv.de/CodeSystem/KBV_CS_EAU_AU_Type";
    private static final String SECTION_TYPE = "https://fhir.kbv.de/CodeSystem/KBV_CS_FOR_Section_Type";
    private static final String TELEMATIK_ID = "https://gematik.de/fhir/sid/telematik-id";

    @Override
    protected String mioId() {
        return "eau";
    }

    /** The IGs that allow the unsigned FHIR XML the library reads and writes; the newer ones are checked below. */
    @Override
    protected List<String> igNames() {
        return List.of("eau", "eau_V_1_1");
    }

    @Override
    protected String uploadContentType() {
        return "application/fhir+xml";
    }

    @Override
    protected String bundleProfilePrefix() {
        return KBV + "KBV_PR_EAU_Bundle";
    }

    /** eau_V_1_1-1 and eau_V_1_2 accept only signed documents; the descriptor declares that for the host. */
    @Test
    void newerIgsRequireSignedDocuments() throws Exception {
        String descriptor = Files.readString(Path.of("src/main/ui5/medunited/mio/eau/MioDescriptor.js"), StandardCharsets.UTF_8);
        for (String ig : List.of("eau_V_1_1-1", "eau_V_1_2")) {
            assertEquals(List.of("application/pkcs7-mime"), igMimeTypes(ig), ig);
            assertTrue(descriptor.contains("igs: [\"eau_V_1_2\", \"eau_V_1_1-1\"]"), "descriptor.signature.igs lists " + ig);
        }
        assertTrue(descriptor.contains("mimeType: \"application/pkcs7-mime\""), "descriptor.signature.mimeType");
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void everyExampleBelongsToTheTestPatient(Path example) throws Exception {
        Patient patient = only(parseBundle(example), Patient.class);
        assertTrue(patient.getIdentifier().stream().anyMatch(i -> TEST_KVNR.equals(i.getValue())),
            example.getFileName() + " must use the test KVNR " + TEST_KVNR);
        assertEquals("Musterfrau-Test", patient.getNameFirstRep().getFamily());
        assertEquals("Erika", patient.getNameFirstRep().getGivenAsSingleString());
        assertEquals("1987-11-23", patient.getBirthDateElement().getValueAsString());
        assertFalse(patient.hasGender(), "KBV_PR_FOR_Patient forbids gender");
        assertTrue(patient.hasAddress(), "eau-angabePatientenAdressePflicht");
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void compositionIsFirstAndEveryReferenceResolves(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        Resource first = bundle.getEntryFirstRep().getResource();
        assertTrue(first instanceof Composition, "A FHIR document starts with its Composition");
        Composition composition = (Composition) first;
        assertTrue(composition.getMeta().getProfile().getFirst().getValue().startsWith(KBV + "KBV_PR_EAU_Composition"));
        assertEquals("Arbeitsunfähigkeit", composition.getTitle());
        assertNotNull(auType(composition), "Composition.type.coding:Art_eAU");
        for (Composition.SectionComponent section : composition.getSection()) {
            for (Reference reference : section.getEntry()) {
                assertNotNull(resolve(bundle, reference.getReference()),
                    example.getFileName() + ": section reference " + reference.getReference());
            }
        }
        assertNotNull(resolve(bundle, composition.getSubject().getReference()), "subject");
        assertNotNull(resolve(bundle, composition.getAuthorFirstRep().getReference()), "author");
        assertNotNull(resolve(bundle, composition.getCustodian().getReference()), "custodian");
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void incapacityPeriodFollowsTheCertificateType(Path example) throws Exception {
        Bundle bundle = parseBundle(example);
        String type = auType(only(bundle, Composition.class));
        List<Condition> au = byProfile(bundle, Condition.class, "KBV_PR_EAU_Condition_AU");
        assertEquals(1, au.size(), "one Condition_AU");
        Period period = au.getFirst().getOnsetPeriod();
        assertTrue(period.hasEnd(), "voraussichtlich bis");
        // eau-angabeAUseitErstbescheinigung / eau-angabeAUseitFolgebescheinigung
        assertEquals(type.startsWith("ERST"), period.hasStart(), example.getFileName() + " " + type);
        assertTrue(au.getFirst().hasExtension("http://hl7.org/fhir/StructureDefinition/condition-assertedDate"));
        List<Condition> icd = byProfile(bundle, Condition.class, "KBV_PR_EAU_Condition_ICD");
        assertTrue(!icd.isEmpty() && icd.size() <= 6, "1..6 ICD diagnoses");
        assertEquals(icd.size(), sections(bundle, "ICD"), "one section per diagnosis");
    }

    @Test
    void fullExampleFillsEverySectionOfTheObjectPage() throws Exception {
        Bundle bundle = parseBundle(example("eau-folge-pkv-full.xml"));
        assertEquals("FOLGE", auType(only(bundle, Composition.class)));
        assertEquals(6, byProfile(bundle, Condition.class, "KBV_PR_EAU_Condition_ICD").size());
        assertEquals(1, byProfile(bundle, Condition.class, "KBV_PR_EAU_Condition_Text").size(), "Diagnoseklartext");
        assertEquals(3, resources(bundle, ServiceRequest.class).size(), "Weitere Schritte");
        Condition au = byProfile(bundle, Condition.class, "KBV_PR_EAU_Condition_AU").getFirst();
        assertTrue(au.hasExtension(KBV + "KBV_EX_EAU_7_weeks") && au.hasExtension(KBV + "KBV_EX_EAU_unemployability")
            && au.hasExtension("http://hl7.org/fhir/StructureDefinition/condition-dueTo"));
        assertEquals("PKV", only(bundle, Coverage.class).getType().getCodingFirstRep().getCode());
    }

    @Test
    void minimalExampleHasNoOptionalSections() throws Exception {
        Bundle bundle = parseBundle(example("eau-erst-end-asv-minimal.xml"));
        assertEquals("ERST_END", auType(only(bundle, Composition.class)));
        assertTrue(resources(bundle, ServiceRequest.class).isEmpty());
        assertTrue(byProfile(bundle, Condition.class, "KBV_PR_EAU_Condition_Text").isEmpty());
        assertEquals(1, sections(bundle, "FOR_PractitionerRole"), "ASV team number");
    }

    @Test
    void examplesCoverAllProfileVersions() throws Exception {
        Set<String> versions = examples().stream().map(p -> {
            try {
                String profile = parseBundle(p).getMeta().getProfile().getFirst().getValue();
                return profile.substring(profile.indexOf('|') + 1);
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }).collect(Collectors.toSet());
        assertEquals(Set.of("1.0.2", "1.2"), versions);
    }

    /** Output of the create mode (templates + XMLModel): every element the KBV eAU 1.2 profiles require. */
    @Test
    void createdExampleContainsAllRequiredElements() throws Exception {
        Bundle bundle = parseBundle(example("eau-created-by-ui.xml"));
        assertTrue(bundle.hasIdentifier() && bundle.hasTimestamp() && bundle.getEntry().size() >= 7);
        assertEquals(KBV + "KBV_PR_EAU_Bundle|1.2", bundle.getMeta().getProfile().getFirst().getValue());

        Composition composition = only(bundle, Composition.class);
        assertTrue(composition.hasDate() && composition.getDateElement().getValueAsString().length() == 10);
        assertTrue(composition.hasExtension(KBV + "KBV_EX_FOR_Legal_basis"), "Rechtsgrundlage");
        assertTrue(composition.getAuthor().stream().anyMatch(a -> "Device".equals(a.getType())
            && "https://fhir.kbv.de/NamingSystem/KBV_NS_FOR_Pruefnummer".equals(a.getIdentifier().getSystem())), "Pruefnummer");
        assertTrue(composition.getType().getCoding().stream().anyMatch(c -> "e010".equals(c.getCode())));
        assertEquals(1, sections(bundle, "AU_Condition"));
        assertEquals(1, sections(bundle, "Coverage"));

        Practitioner practitioner = only(bundle, Practitioner.class);
        assertEquals(Set.of("PRN", "LANR"), identifierTypes(practitioner.getIdentifier()));
        assertTrue(practitioner.getIdentifier().stream().anyMatch(i -> TELEMATIK_ID.equals(i.getSystem())));
        assertTrue(practitioner.getIdentifier().stream().allMatch(i -> !"LANR".equals(i.getType().getCodingFirstRep().getCode())
            || i.getValue().matches("[0-9]{9}")));
        assertEquals(2, practitioner.getQualification().size(), "Typ and Berufsbezeichnung");
        assertTrue(practitioner.getQualification().get(1).getCode().hasText());
        assertTrue(practitioner.getNameFirstRep().hasFamily() && practitioner.getNameFirstRep().hasGiven());

        Organization organization = only(bundle, Organization.class);
        assertEquals(Set.of("PRN", "BSNR"), identifierTypes(organization.getIdentifier()));
        assertTrue(organization.hasName() && organization.getTelecom().stream().anyMatch(t -> t.hasValue()));
        assertAddressLine(organization.getAddressFirstRep());

        Patient patient = only(bundle, Patient.class);
        assertEquals("KVZ10", patient.getIdentifierFirstRep().getType().getCodingFirstRep().getCode());
        assertEquals("http://fhir.de/sid/gkv/kvid-10", patient.getIdentifierFirstRep().getSystem());
        assertAddressLine(patient.getAddressFirstRep());
        assertTrue(patient.getAddressFirstRep().hasPostalCode());

        Coverage coverage = only(bundle, Coverage.class);
        for (String url : List.of("versichertenart", "besondere-personengruppe", "dmp-kennzeichen")) {
            assertTrue(coverage.hasExtension("http://fhir.de/StructureDefinition/gkv/" + url), url);
        }
        assertTrue(coverage.getPayorFirstRep().getIdentifier().getValue().matches("[0-9]{9}"));
        assertTrue(coverage.getPayorFirstRep().hasDisplay());

        Condition au = byProfile(bundle, Condition.class, "KBV_PR_EAU_Condition_AU").getFirst();
        assertTrue(au.getOnsetPeriod().hasEnd());
        assertEquals(au.getAsserter().getReference(), composition.getAuthorFirstRep().getReference(), "eau-referenzAufAusstellendePerson-1");
        List<Condition> icd = byProfile(bundle, Condition.class, "KBV_PR_EAU_Condition_ICD");
        assertEquals(2, icd.size());
        assertEquals(2, sections(bundle, "ICD"));
        for (Condition condition : icd) {
            Coding coding = condition.getCode().getCodingFirstRep();
            assertEquals("http://fhir.de/CodeSystem/bfarm/icd-10-gm", coding.getSystem());
            assertTrue(coding.hasVersion() && coding.getCode().matches("[A-Z][0-9]{2}(\\.[0-9A-Z-]{1,2})?"));
            assertTrue(coding.hasExtension("http://fhir.de/StructureDefinition/icd-10-gm-diagnosesicherheit"));
            assertEquals(composition.getAuthorFirstRep().getReference(), condition.getAsserter().getReference());
        }
        assertEquals(resources(bundle, ServiceRequest.class).size(), sections(bundle, "AU_weiter"));
        assertTrue(Files.readString(example("eau-created-by-ui.xml")).indexOf("value=\"\"") < 0, "no empty values");
    }

    private static void assertAddressLine(Address address) {
        assertTrue(address.hasLine() && address.hasCity(), "address line and city");
        assertTrue(address.getLine().getFirst().hasExtension("http://hl7.org/fhir/StructureDefinition/iso21090-ADXP-streetName"),
            "streetName part of the address line");
    }

    private static Set<String> identifierTypes(List<Identifier> identifiers) {
        return identifiers.stream().map(i -> i.getType().getCodingFirstRep().getCode()).collect(Collectors.toSet());
    }

    private static String auType(Composition composition) {
        return composition.getType().getCoding().stream().filter(c -> AU_TYPE.equals(c.getSystem()))
            .map(Coding::getCode).findFirst().orElse(null);
    }

    private static long sections(Bundle bundle, String code) {
        return only(bundle, Composition.class).getSection().stream()
            .filter(s -> s.getCode().getCoding().stream().anyMatch(c -> SECTION_TYPE.equals(c.getSystem()) && code.equals(c.getCode())))
            .count();
    }

    /** reference as fullUrl (urn:uuid, absolute URL) or relative Type/id */
    private static Resource resolve(Bundle bundle, String reference) {
        return bundle.getEntry().stream().filter(e -> Objects.equals(e.getFullUrl(), reference)
                || (e.getResource().fhirType() + "/" + e.getResource().getIdPart()).equals(reference))
            .map(Bundle.BundleEntryComponent::getResource).findFirst().orElse(null);
    }

    private Path example(String name) throws Exception {
        return examples().stream().filter(p -> p.getFileName().toString().equals(name)).findFirst().orElseThrow();
    }

    private static <T extends Resource> List<T> byProfile(Bundle bundle, Class<T> type, String profile) {
        return resources(bundle, type).stream()
            .filter(r -> r.getMeta().getProfile().stream().anyMatch(p -> p.getValue().startsWith(KBV + profile + "|")))
            .toList();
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
