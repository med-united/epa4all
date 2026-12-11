package de.servicehealth.epa4all.mio.dmpost;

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
 * Examples of the eDMP Osteoporose (KBV CDA R1 "levelone" with SCIPHOX observations, not FHIR).
 * The KBV XML schema itself is not part of the repository; see SPEC.md (Beispieldaten) for the xmllint check.
 */
class DmpOstExamplesTest extends AbstractMioExampleTest {

    private static final String CDA = "urn::hl7-org/cda";
    private static final String SCIPHOX = "urn::sciphox-org/sciphox";
    private static final String TEST_KVNR = "X110485291";
    private static final List<String> PARAGRAPHS = List.of("Administrative Daten", "Anamnese- und Befunddaten",
        "Sonstige Befunde und nichtmedikamentöse Behandlung", "Medikamentöse Behandlung", "Schulungen", "Behandlungsplanung");
    private static final Set<String> DOCUMENT_TYPES = Set.of("EDMP_OST_EE", "EDMP_OST_EV");
    private static final Pattern PRUEFNUMMER = Pattern.compile("[XYZV]/109/\\d{2}(0[1-9]|1[012])/\\d{2}/[A-Za-z0-9]{3}");

    @Override
    protected String mioId() {
        return "dmpost";
    }

    @Override
    protected List<String> igNames() {
        return List.of("dmp_ost_V_1");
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
    void exampleIsAnEdmpOstLevelone(Path example) throws Exception {
        Document document = parse(example);
        Element root = document.getDocumentElement();
        assertEquals("levelone", root.getLocalName());
        assertEquals(CDA, root.getNamespaceURI());
        assertTrue(DOCUMENT_TYPES.contains(documentType(document)), example.getFileName() + ": " + documentType(document));
        assertEquals("11", first(document, SCIPHOX, "DMP_Kennzeichnung").getAttribute("V"), "DMP_Kennzeichnung Osteoporose (IG eventCodeList)");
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
    void sixParagraphsInSchemaOrderWithoutEmptyValues(Path example) throws Exception {
        Document document = parse(example);
        assertEquals(PARAGRAPHS, elements(document, CDA, "caption_cd").stream().map(e -> e.getAttribute("DN")).toList());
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

    /** values of an observation's Ergebnistext elements */
    private static List<String> texts(Element paragraph, String parameter) {
        List<String> result = new ArrayList<>();
        for (Element observation : elements(paragraph, SCIPHOX, "Beobachtung")) {
            if (parameter.equals(child(observation, "Parameter").getAttribute("DN"))) {
                elements(observation, SCIPHOX, "Ergebnistext").forEach(e -> result.add(e.getAttribute("V")));
            }
        }
        return result;
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void observationsMatchTheDocumentKind(Path example) throws Exception {
        Document document = parse(example);
        boolean ee = documentType(document).endsWith("_EE");
        List<String> findings = parameters(elements(document, CDA, "paragraph").get(1));
        List<String> trainings = parameters(elements(document, CDA, "paragraph").get(4));
        // plausibility rules Anlage 20: these fields are required in one kind and not allowed in the other
        assertEquals(ee, findings.contains("Osteoporosebedingte Fraktur in den letzten 12 Monaten"));
        assertEquals(ee, findings.contains("Stürze in den letzten 6 Monaten"));
        assertEquals(ee, trainings.contains("Schulung bereits vor Einschreibung in das DMP wahrgenommen"));
        assertEquals(!ee, findings.contains("Neu aufgetretene osteoporosebedingte Fraktur seit der letzten Dokumentation"));
        assertEquals(!ee, findings.contains("Stürze seit der letzten Dokumentation"));
        assertEquals(!ee, trainings.contains("Empfohlene Schulung wahrgenommen"));
        for (Element value : elements(document, SCIPHOX, "Ergebniswert")) {
            String parameter = child((Element) value.getParentNode(), "Parameter").getAttribute("DN");
            if (parameter.startsWith("Stürze")) {
                assertEquals("{Anzahl}", value.getAttribute("U"), "count unit of the falls");
                assertTrue(value.getAttribute("V").matches("\\d{1,2}"), "0..99 without decimals");
            }
        }
        // test person (born 1987) is younger than 70: the age-dependent fall risk field is not allowed
        assertFalse(findings.contains("Teilnehmerinnen und Teilnehmer ab 70 Jahre: erhöhtes Sturzrisiko"));
        assertFalse(parameters(elements(document, CDA, "paragraph").get(2))
            .contains("Teilnehmerinnen und Teilnehmer ab 70 Jahre: erhöhtes Sturzrisiko"));
    }

    @Test
    void fullExamplesFillEverySectionOfTheObjectPage() throws Exception {
        Document ee = parse(example("dmp-ost-ee-full.xml"));
        assertEquals("EDMP_OST_EE", documentType(ee));
        List<Element> paragraphs = elements(ee, CDA, "paragraph");
        assertTrue(parameters(paragraphs.get(1)).containsAll(List.of("Körpergröße", "Körpergewicht",
            "Osteoporosebedingte Fraktur in den letzten 12 Monaten", "Lokalisation der osteoporosebedingten Fraktur",
            "Stürze in den letzten 6 Monaten")));
        assertEquals(List.of("Beckenfraktur", "Radiusfraktur"), texts(paragraphs.get(1), "Lokalisation der osteoporosebedingten Fraktur"));
        assertTrue(parameters(paragraphs.get(2)).contains(
            "Bei Teilnehmerinnen und Teilnehmern mit erhöhtem Sturzrisiko oder Stürzen: Sturzprophylaxemaßnahme empfohlen"));
        assertEquals(List.of("Nein", "Nicht möglich"), texts(paragraphs.get(2), "Regelmäßiges körperliches Training"), "multiple choice");
        assertTrue(parameters(paragraphs.get(3)).containsAll(List.of("Aktuelle osteoporosespezifische Medikation",
            "Dauer der osteoporosespezifischen Medikation")));
        assertEquals(3, texts(paragraphs.get(5), "Vom Patienten gewünschte Informationsangebote der Krankenkasse").size());

        Document ev = parse(example("dmp-ost-ev-full.xml"));
        assertEquals("EDMP_OST_EV", documentType(ev));
        List<Element> evParagraphs = elements(ev, CDA, "paragraph");
        assertTrue(parameters(evParagraphs.get(1)).containsAll(List.of(
            "Neu aufgetretene osteoporosebedingte Fraktur seit der letzten Dokumentation", "Stürze seit der letzten Dokumentation")));
        assertTrue(parameters(evParagraphs.get(4)).contains("Empfohlene Schulung wahrgenommen"));
    }

    @Test
    void minimalExampleHasOnlyTheRequiredFields() throws Exception {
        Document minimal = parse(example("dmp-ost-ee-minimal.xml"));
        List<Element> paragraphs = elements(minimal, CDA, "paragraph");
        assertEquals(List.of("Nein"), texts(paragraphs.get(1), "Osteoporosebedingte Fraktur in den letzten 12 Monaten"));
        assertFalse(parameters(paragraphs.get(1)).contains("Lokalisation der osteoporosebedingten Fraktur"), "no fracture, no localisation");
        assertEquals(List.of("Regelmäßiges körperliches Training"), parameters(paragraphs.get(2)), "no falls, no prophylaxis");
        assertEquals(List.of("Dokumentationsintervall"), parameters(paragraphs.get(5)), "optional information offers omitted");
        assertEquals(List.of("Keine osteoporosespezifische Medikation"), texts(paragraphs.get(3), "Aktuelle osteoporosespezifische Medikation"));
    }

    @Test
    void createdByUiExampleComesFromTheCreateMode() throws Exception {
        Path created = example("dmp-ost-created-by-ui.xml");
        Document document = parse(created);
        assertEquals("epa4all", first(document, SCIPHOX, "SoftwareName").getAttribute("V"));
        String bsnr = elements(first(document, CDA, "provider"), CDA, "id").stream()
            .filter(e -> "BSNR".equals(e.getAttribute("RT"))).findFirst().orElseThrow().getAttribute("EX");
        Element patientId = first(first(document, CDA, "patient"), CDA, "id");
        assertEquals(bsnr, patientId.getAttribute("RT"), "DMP-Fallnummer with the BSNR as root");
        assertEquals(bsnr, first(document, CDA, "id").getAttribute("RT"), "document id with the BSNR as root");
        assertTrue(Files.readString(created).contains("produced by the create mode of medunited.mio.dmpost"), "origin comment");
    }
}
