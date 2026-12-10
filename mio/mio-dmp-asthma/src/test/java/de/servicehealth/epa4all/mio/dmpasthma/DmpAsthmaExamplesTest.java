package de.servicehealth.epa4all.mio.dmpasthma;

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
 * Examples of the eDMP Asthma bronchiale (KBV CDA R1 "levelone" with SCIPHOX observations, not FHIR).
 * The KBV XML schema itself is not part of the repository; see SPEC.md (Beispieldaten) for the xmllint check.
 */
class DmpAsthmaExamplesTest extends AbstractMioExampleTest {

    private static final String CDA = "urn::hl7-org/cda";
    private static final String SCIPHOX = "urn::sciphox-org/sciphox";
    private static final String TEST_KVNR = "X110485291";
    private static final List<String> PARAGRAPHS = List.of("Administrative Daten", "Anamnese- und Befunddaten",
        "Relevante Ereignisse", "Medikamente", "Schulung", "Behandlungsplanung");
    /** only the Verlaufsdokumentation has the paragraph "Relevante Ereignisse" (Schnittstellenbeschreibung 6.1.6) */
    private static final String EV_ONLY_PARAGRAPH = "Relevante Ereignisse";
    private static final Set<String> DOCUMENT_TYPES = Set.of("EDMP_ASTHMA_EE", "EDMP_ASTHMA_EV");
    private static final String FEV1 = "Aktueller FEV1-Wert (mindestens alle 12 Monate)";
    private static final Pattern PRUEFNUMMER = Pattern.compile("[XYZV]/103/\\d{2}(0[1-9]|1[012])/\\d{2}/[A-Za-z0-9]{3}");

    @Override
    protected String mioId() {
        return "dmpasthma";
    }

    @Override
    protected List<String> igNames() {
        return List.of("dmp_asthma_V_4");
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
    void exampleIsAnEdmpAsthmaLevelone(Path example) throws Exception {
        Document document = parse(example);
        Element root = document.getDocumentElement();
        assertEquals("levelone", root.getLocalName());
        assertEquals(CDA, root.getNamespaceURI());
        assertTrue(DOCUMENT_TYPES.contains(documentType(document)), example.getFileName() + ": " + documentType(document));
        assertEquals("05", first(document, SCIPHOX, "DMP_Kennzeichnung").getAttribute("V"), "DMP_Kennzeichnung Asthma (IG eventCodeList)");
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
    void paragraphsOfTheDocumentKindInSchemaOrderWithoutEmptyValues(Path example) throws Exception {
        Document document = parse(example);
        boolean ev = documentType(document).endsWith("_EV");
        List<String> expected = PARAGRAPHS.stream().filter(p -> ev || !EV_ONLY_PARAGRAPH.equals(p)).toList();
        assertEquals(expected, elements(document, CDA, "caption_cd").stream().map(e -> e.getAttribute("DN")).toList());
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

    /** observation with the parameter anywhere in the document */
    private static Element observation(Document document, String parameter) {
        return elements(document, SCIPHOX, "Beobachtung").stream()
            .filter(e -> parameter.equals(child(e, "Parameter").getAttribute("DN"))).findFirst().orElse(null);
    }

    @Test
    void fullExamplesFillEverySectionOfTheObjectPage() throws Exception {
        Document ee = parse(example("dmp-asthma-ee-full.xml"));
        assertEquals("EDMP_ASTHMA_EE", documentType(ee));
        List<Element> paragraphs = elements(ee, CDA, "paragraph");
        assertTrue(parameters(paragraphs.get(1)).containsAll(List.of("Körpergröße", "Körpergewicht",
            "In den letzten 4 Wochen: Häufigkeit von Asthma-Symptomen tagsüber", FEV1)));
        assertEquals("Prozent des Sollwertes", child(observation(ee, FEV1), "Ergebniswert").getAttribute("U"), "measured FEV1");
        assertTrue(parameters(paragraphs.get(3)).contains("Asthma-Schulung schon vor Einschreibung in DMP bereits wahrgenommen"));
        assertEquals(2, elements(observation(ee, "Inhalative Glukokortikosteroide"), SCIPHOX, "Ergebnistext").size(), "multiple choice");

        Document ev = parse(example("dmp-asthma-ev-full.xml"));
        assertEquals("EDMP_ASTHMA_EV", documentType(ev));
        List<Element> evParagraphs = elements(ev, CDA, "paragraph");
        assertTrue(parameters(evParagraphs.get(2)).contains(
            "Ungeplante, auch notfallmäßige (ambulant und stationär) ärztliche Behandlung wegen Asthma bronchiale seit der letzten Dokumentation"));
        assertTrue(parameters(evParagraphs.get(4)).contains("Empfohlene Asthma-Schulung wahrgenommen"));
        assertFalse(parameters(evParagraphs.get(4)).contains("Asthma-Schulung schon vor Einschreibung in DMP bereits wahrgenommen"));
        assertEquals(2, elements(observation(ev, "Therapieanpassung"), SCIPHOX, "Ergebnistext").size());
    }

    @Test
    void minimalExampleUsesTheAlternatives() throws Exception {
        Document minimal = parse(example("dmp-asthma-ee-minimal.xml"));
        assertFalse(parameters(elements(minimal, CDA, "paragraph").get(4))
            .contains("Vom Patienten gewünschte Informationsangebote der Krankenkasse"), "only required fields");
        assertEquals("Nicht durchgeführt", child(observation(minimal, FEV1), "Ergebnistext").getAttribute("V"), "FEV1 not measured");
        assertEquals("Keine der genannten Erkrankungen", child(observation(minimal, "Begleiterkrankungen"), "Ergebnistext").getAttribute("V"));
    }

    @Test
    void createdByUiExampleComesFromTheCreateMode() throws Exception {
        Path created = example("dmp-asthma-created-by-ui.xml");
        Document document = parse(created);
        assertEquals("epa4all", first(document, SCIPHOX, "SoftwareName").getAttribute("V"));
        String bsnr = elements(first(document, CDA, "provider"), CDA, "id").stream()
            .filter(e -> "BSNR".equals(e.getAttribute("RT"))).findFirst().orElseThrow().getAttribute("EX");
        Element patientId = first(first(document, CDA, "patient"), CDA, "id");
        assertEquals(bsnr, patientId.getAttribute("RT"), "DMP-Fallnummer with the BSNR as root");
        assertEquals(bsnr, first(document, CDA, "id").getAttribute("RT"), "document id with the BSNR as root");
        assertTrue(Files.readString(created).contains("produced by the create mode of medunited.mio.dmpasthma"), "origin comment");
        if ("EDMP_ASTHMA_EE".equals(documentType(document))) {
            assertFalse(elements(document, CDA, "caption_cd").stream().anyMatch(e -> EV_ONLY_PARAGRAPH.equals(e.getAttribute("DN"))),
                "EV-only paragraph removed by the create mode");
        }
    }
}
