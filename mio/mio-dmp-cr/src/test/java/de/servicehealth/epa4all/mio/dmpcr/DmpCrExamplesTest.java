package de.servicehealth.epa4all.mio.dmpcr;

import de.servicehealth.epa4all.mio.AbstractMioExampleTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;

import javax.xml.parsers.DocumentBuilderFactory;
import java.io.ByteArrayInputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Examples of the eDMP Chronischer Rückenschmerz (KBV CDA R1 "levelone" with SCIPHOX observations, not FHIR).
 * The KBV XML schema itself is not part of the repository; see SPEC.md (Beispieldaten) for the xmllint check.
 */
class DmpCrExamplesTest extends AbstractMioExampleTest {

    private static final String CDA = "urn::hl7-org/cda";
    private static final String SCIPHOX = "urn::sciphox-org/sciphox";
    private static final String TEST_KVNR = "X110485291";
    /** order of the Schnittstellenbeschreibung (XML-Code 3); "Relevante Ereignisse" only in the Verlaufsdokumentation */
    private static final List<String> PARAGRAPHS = List.of("Administrative Daten", "Anamnese- und Befunddaten",
        "Relevante Ereignisse", "Medikamente", "Schulung", "Sonstige Behandlung", "Behandlungsplanung");
    private static final String EVENTS = "Relevante Ereignisse";
    private static final Set<String> DOCUMENT_TYPES = Set.of("EDMP_CR_EE", "EDMP_CR_EV");
    private static final String CPG3 = "CPG Item 3: Durchschnittliche Stärke der Kreuzschmerzen in den letzten drei Monaten "
        + "(0 = \"Keine\" bis 10 = \"Stärkster Schmerz\")";
    private static final Pattern PRUEFNUMMER = Pattern.compile("[XYZV]/107/\\d{2}(0[1-9]|1[012])/\\d{2}/[A-Za-z0-9]{3}");

    @Override
    protected String mioId() {
        return "dmpcr";
    }

    @Override
    protected List<String> igNames() {
        return List.of("dmp_cr_V_1");
    }

    @Override
    protected String uploadContentType() {
        return "application/hl7-v3";
    }

    @Override
    protected String bundleProfilePrefix() {
        return null;
    }

    private static Document parse(Path example) throws Exception {
        DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
        factory.setNamespaceAware(true);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        return factory.newDocumentBuilder().parse(new ByteArrayInputStream(Files.readAllBytes(example)));
    }

    private Path example(String name) throws Exception {
        return examples().stream().filter(p -> p.getFileName().toString().equals(name)).findFirst().orElseThrow();
    }

    private static List<Element> elements(Node parent, String namespace, String name) {
        List<Element> result = new ArrayList<>();
        NodeList list = parent instanceof Document d ? d.getElementsByTagNameNS(namespace, name)
            : ((Element) parent).getElementsByTagNameNS(namespace, name);
        for (int i = 0; i < list.getLength(); i++) {
            result.add((Element) list.item(i));
        }
        return result;
    }

    private static Element first(Node parent, String namespace, String name) {
        List<Element> list = elements(parent, namespace, name);
        assertFalse(list.isEmpty(), "element " + name + " missing");
        return list.getFirst();
    }

    private static Element child(Element parent, String name) {
        for (Node n = parent.getFirstChild(); n != null; n = n.getNextSibling()) {
            if (n instanceof Element e && name.equals(e.getLocalName())) {
                return e;
            }
        }
        return null;
    }

    /** parameter names of the direct observations of a paragraph */
    private static List<String> parameters(Element paragraph) {
        List<String> result = new ArrayList<>();
        Element observations = first(paragraph, SCIPHOX, "Beobachtungen");
        for (Node n = observations.getFirstChild(); n != null; n = n.getNextSibling()) {
            if (n instanceof Element e && "Beobachtung".equals(e.getLocalName())) {
                result.add(child(e, "Parameter").getAttribute("DN"));
            }
        }
        return result;
    }

    private static String documentType(Document document) {
        return first(document, CDA, "document_type_cd").getAttribute("V");
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void exampleIsAnEdmpCrLevelone(Path example) throws Exception {
        Document document = parse(example);
        Element root = document.getDocumentElement();
        assertEquals("levelone", root.getLocalName());
        assertEquals(CDA, root.getNamespaceURI());
        assertTrue(DOCUMENT_TYPES.contains(documentType(document)), example.getFileName() + ": " + documentType(document));
        assertEquals("09", first(document, SCIPHOX, "DMP_Kennzeichnung").getAttribute("V"), "DMP_Kennzeichnung Rückenschmerz (IG eventCodeList)");
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void everyExampleBelongsToTheTestPatient(Path example) throws Exception {
        Document document = parse(example);
        assertEquals(TEST_KVNR, first(document, SCIPHOX, "Versichertennummer").getAttribute("V"));
        Element patient = first(document, CDA, "patient");
        assertEquals("Musterfrau-Test", first(patient, CDA, "FAM").getAttribute("V"));
        assertEquals("1987-11-23", first(patient, CDA, "birth_dttm").getAttribute("V"));
        assertEquals("F", first(patient, CDA, "administrative_gender_cd").getAttribute("V"));
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void paragraphsInSchemaOrderWithoutEmptyValues(Path example) throws Exception {
        Document document = parse(example);
        boolean ev = documentType(document).endsWith("_EV");
        List<String> expected = PARAGRAPHS.stream().filter(p -> ev || !EVENTS.equals(p)).toList();
        assertEquals(expected, elements(document, CDA, "caption_cd").stream().map(e -> e.getAttribute("DN")).toList(),
            "six paragraphs (EE) or seven (EV, with " + EVENTS + ")");
        for (Element paragraph : elements(document, CDA, "paragraph")) {
            assertFalse(parameters(paragraph).isEmpty(), "paragraph without observations");
        }
        for (Element observation : elements(document, SCIPHOX, "Beobachtung")) {
            assertTrue(child(observation, "Ergebnistext") != null || child(observation, "Ergebniswert") != null
                    || child(observation, "Beobachtungen") != null || child(observation, "Zeitpunkt_dttm") != null,
                "observation " + child(observation, "Parameter").getAttribute("DN") + " without result (KBV: omit it)");
        }
        String xml = Files.readString(example);
        assertFalse(xml.contains("V=\"\"") || xml.contains("EX=\"\""), "empty values");
        assertFalse(xml.contains("{{"), "placeholders left");
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void headerHasTheRequiredKbvData(Path example) throws Exception {
        Document document = parse(example);
        Element provider = first(document, CDA, "provider");
        List<String> roots = elements(provider, CDA, "id").stream().map(e -> e.getAttribute("RT")).toList();
        assertTrue(roots.contains("BSNR") && roots.contains("LANR"), "BSNR and LANR: " + roots);
        assertTrue(first(provider, CDA, "telecom").getAttribute("V").matches("(tel|fax|mailto|http|ftp):.*"));
        assertFalse(first(provider, CDA, "CTY").getAttribute("V").isBlank());
        Element patient = first(document, CDA, "patient");
        assertFalse(first(patient, CDA, "id").getAttribute("EX").isBlank(), "DMP-Fallnummer");
        assertTrue(first(document, SCIPHOX, "Kostentraegerkennung").getAttribute("V").matches("\\d{9}"));
        assertTrue(first(document, SCIPHOX, "Versichertenart").getAttribute("V").matches("[135]"));
        Element software = first(document, SCIPHOX, "Software");
        assertEquals("KBV-Prüfnummer", child(software, "id").getAttribute("RT"));
        assertTrue(PRUEFNUMMER.matcher(child(software, "id").getAttribute("EX")).matches());
    }

    /** parameter names of the paragraph with the caption */
    private static List<String> parameters(Document document, String caption) {
        return elements(document, CDA, "paragraph").stream()
            .filter(p -> caption.equals(first(p, CDA, "caption_cd").getAttribute("DN")))
            .findFirst().map(DmpCrExamplesTest::parameters).orElse(List.of());
    }

    @Test
    void fullExamplesFillEverySectionOfTheObjectPage() throws Exception {
        Document ee = parse(example("dmp-cr-ee-full.xml"));
        assertEquals("EDMP_CR_EE", documentType(ee));
        assertTrue(parameters(ee, "Anamnese- und Befunddaten").containsAll(List.of("Körpergröße", "Körpergewicht",
            "Blutdruck systolisch", "Blutdruck diastolisch", "Raucher", "Begleiterkrankungen")));
        assertTrue(parameters(ee, "Schulung").contains("Bereits vor Einschreibung in das DMP an einer multimodalen Schulung teilgenommen"));
        assertTrue(parameters(ee, "Sonstige Behandlung").contains(CPG3));
        assertTrue(parameters(ee, "Behandlungsplanung").contains("Vom Patienten gewünschte Informationsangebote der Krankenkasse"));
        assertTrue(parameters(ee, EVENTS).isEmpty(), "no Relevante Ereignisse in an Erstdokumentation");

        Document ev = parse(example("dmp-cr-ev-full.xml"));
        assertEquals("EDMP_CR_EV", documentType(ev));
        assertEquals(List.of("Ungeplante ambulante oder stationäre kreuzschmerzbedingte Akutbehandlung seit der letzten Dokumentation"),
            parameters(ev, EVENTS));
        assertTrue(parameters(ev, "Schulung").contains("Kreuzschmerz-spezifische Schulung wahrgenommen"));
        assertFalse(parameters(ev, "Schulung").contains("Bereits vor Einschreibung in das DMP an einer multimodalen Schulung teilgenommen"));
        assertTrue(parameters(ev, "Sonstige Behandlung").containsAll(List.of(
            "Erreichung mindestens eines der individuell vereinbarten Ziele seit der letzten Dokumentation",
            "Beendigung der DMP-Teilnahme vereinbart")));
    }

    @Test
    void minimalExampleUsesTheAlternatives() throws Exception {
        Document minimal = parse(example("dmp-cr-ee-minimal.xml"));
        assertFalse(parameters(minimal, "Behandlungsplanung").contains("Vom Patienten gewünschte Informationsangebote der Krankenkasse"),
            "only required fields");
        String xml = Files.readString(example("dmp-cr-ee-minimal.xml"));
        assertTrue(xml.contains("V=\"Ja, länger als 12 Wochen\""), "opioids");
        assertTrue(xml.contains("V=\"Jedes zweite Quartal\""), "interval");
        assertTrue(xml.contains("<sciphox:Ergebniswert V=\"0\" U=\"{Punktzahl}\"/>"), "CPG score 0");
    }

    @Test
    void createdByUiExampleComesFromTheCreateMode() throws Exception {
        Path created = example("dmp-cr-created-by-ui.xml");
        Document document = parse(created);
        assertEquals("X/107/0001/00/000", child(first(document, SCIPHOX, "Software"), "id").getAttribute("EX"), "placeholder Prüfnummer");
        assertEquals("epa4all", first(document, SCIPHOX, "SoftwareName").getAttribute("V"));
        String bsnr = elements(first(document, CDA, "provider"), CDA, "id").stream()
            .filter(e -> "BSNR".equals(e.getAttribute("RT"))).findFirst().orElseThrow().getAttribute("EX");
        Element patientId = first(first(document, CDA, "patient"), CDA, "id");
        assertEquals(bsnr, patientId.getAttribute("RT"), "DMP-Fallnummer with the BSNR as root");
        assertEquals(bsnr, first(document, CDA, "id").getAttribute("RT"), "document id with the BSNR as root");
        assertTrue(Files.readString(created).contains("produced by the create mode of medunited.mio.dmpcr"), "origin comment");
    }
}
