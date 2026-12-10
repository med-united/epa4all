package de.servicehealth.epa4all.mio.dmpcopd;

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
 * Examples of the eDMP COPD (KBV CDA R1 "levelone" with SCIPHOX observations, not FHIR).
 * The KBV XML schema itself is not part of the repository; see SPEC.md (Beispieldaten) for the xmllint check.
 */
class DmpCopdExamplesTest extends AbstractMioExampleTest {

    private static final String CDA = "urn::hl7-org/cda";
    private static final String SCIPHOX = "urn::sciphox-org/sciphox";
    private static final String TEST_KVNR = "X110485291";
    private static final List<String> PARAGRAPHS = List.of("Administrative Daten", "Anamnese- und Befunddaten",
        "Relevante Ereignisse", "Medikamente", "Schulung", "Behandlungsplanung");
    /** an Erstdokumentation has no "Relevante Ereignisse" (KBV Schnittstellenbeschreibung COPD 6.1.6) */
    private static final List<String> PARAGRAPHS_EE = PARAGRAPHS.stream().filter(p -> !"Relevante Ereignisse".equals(p)).toList();
    private static final Set<String> DOCUMENT_TYPES = Set.of("EDMP_COPD_EE", "EDMP_COPD_EV");
    private static final Pattern PRUEFNUMMER = Pattern.compile("[XYZV]/105/\\d{2}(0[1-9]|1[012])/\\d{2}/[A-Za-z0-9]{3}");

    @Override
    protected String mioId() {
        return "dmpcopd";
    }

    @Override
    protected List<String> igNames() {
        return List.of("dmp_copd_V_4");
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
    void exampleIsAnEdmpCopdLevelone(Path example) throws Exception {
        Document document = parse(example);
        Element root = document.getDocumentElement();
        assertEquals("levelone", root.getLocalName());
        assertEquals(CDA, root.getNamespaceURI());
        assertTrue(DOCUMENT_TYPES.contains(documentType(document)), example.getFileName() + ": " + documentType(document));
        assertEquals("06", first(document, SCIPHOX, "DMP_Kennzeichnung").getAttribute("V"), "DMP_Kennzeichnung COPD (IG eventCodeList)");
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
        assertEquals(documentType(document).endsWith("_EE") ? PARAGRAPHS_EE : PARAGRAPHS,
            elements(document, CDA, "caption_cd").stream().map(e -> e.getAttribute("DN")).toList());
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

    /** direct parameters of the paragraph with the caption */
    private static List<String> parameters(Document document, String caption) {
        return elements(document, CDA, "paragraph").stream()
            .filter(p -> caption.equals(first(p, CDA, "caption_cd").getAttribute("DN"))).findFirst()
            .map(DmpCopdExamplesTest::parameters).orElse(List.of());
    }

    @Test
    void fullExamplesFillEverySectionOfTheObjectPage() throws Exception {
        Document ee = parse(example("dmp-copd-ee-full.xml"));
        assertEquals("EDMP_COPD_EE", documentType(ee));
        assertTrue(parameters(ee, "Anamnese- und Befunddaten").containsAll(List.of("Körpergröße", "Körpergewicht",
            "Aktueller FEV1-Wert (alle sechs bis zwölf Monate)", "Klinische Einschätzung des Osteoporoserisikos durchgeführt")));
        assertTrue(parameters(ee, "Schulung").contains("Schulung schon vor der Einschreibung in DMP bereits wahrgenommen"));
        assertTrue(parameters(ee, "Behandlungsplanung").contains("Empfehlung zum Tabakverzicht ausgesprochen"));
        assertEquals(5, parameters(ee, "Medikamente").size(), "all medication parameters");

        Document ev = parse(example("dmp-copd-ev-full.xml"));
        assertEquals("EDMP_COPD_EV", documentType(ev));
        assertTrue(parameters(ev, "Relevante Ereignisse").containsAll(List.of("Häufigkeit von Exazerbationen seit der letzten Dokumentation",
            "Ungeplante, auch notfallmäßige (ambulant und stationär) ärztliche Behandlung wegen COPD seit der letzten Dokumentation")));
        assertTrue(parameters(ev, "Schulung").contains("Empfohlene Schulung wahrgenommen"));
        assertFalse(parameters(ev, "Schulung").contains("Schulung schon vor der Einschreibung in DMP bereits wahrgenommen"), "EE only");
        assertTrue(parameters(ev, "Behandlungsplanung").contains("An einem Tabakentwöhnungsprogramm seit der letzten Empfehlung teilgenommen"));
    }

    @Test
    void minimalExampleUsesTheAlternatives() throws Exception {
        Document minimal = parse(example("dmp-copd-ee-minimal.xml"));
        assertFalse(parameters(minimal, "Behandlungsplanung").contains("Empfehlung zum Tabakverzicht ausgesprochen"), "only required fields");
        String xml = Files.readString(example("dmp-copd-ee-minimal.xml"));
        assertTrue(xml.contains("V=\"Nicht durchgeführt\""), "FEV1 not measured");
        assertFalse(xml.contains("Prozent des Soll-Wertes"), "no FEV1 value");
        Element longActing = elements(minimal, SCIPHOX, "Beobachtung").stream()
            .filter(o -> "Lang wirksame Beta-2-Sympathomimetika".equals(child(o, "Parameter").getAttribute("DN"))).findFirst().orElseThrow();
        assertEquals(List.of("Keine", "Kontraindikation"),
            elements(longActing, SCIPHOX, "Ergebnistext").stream().map(e -> e.getAttribute("V")).toList(), "multiple choice combination");
    }

    @Test
    void createdByUiExampleComesFromTheCreateMode() throws Exception {
        Path created = example("dmp-copd-created-by-ui.xml");
        Document document = parse(created);
        assertEquals("epa4all", first(document, SCIPHOX, "SoftwareName").getAttribute("V"));
        String bsnr = elements(first(document, CDA, "provider"), CDA, "id").stream()
            .filter(e -> "BSNR".equals(e.getAttribute("RT"))).findFirst().orElseThrow().getAttribute("EX");
        Element patientId = first(first(document, CDA, "patient"), CDA, "id");
        assertEquals(bsnr, patientId.getAttribute("RT"), "DMP-Fallnummer with the BSNR as root");
        assertEquals(bsnr, first(document, CDA, "id").getAttribute("RT"), "document id with the BSNR as root");
        assertTrue(Files.readString(created).contains("produced by the create mode of medunited.mio.dmpcopd"), "origin comment");
    }
}
