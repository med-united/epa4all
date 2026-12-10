package de.servicehealth.epa4all.mio.dmpdepression;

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
 * Examples of the eDMP Depression (KBV CDA R1 "levelone" with SCIPHOX observations, not FHIR).
 * The KBV XML schema itself is not part of the repository; see SPEC.md (Beispieldaten) for the xmllint check.
 */
class DmpDepressionExamplesTest extends AbstractMioExampleTest {

    private static final String CDA = "urn::hl7-org/cda";
    private static final String SCIPHOX = "urn::sciphox-org/sciphox";
    private static final String TEST_KVNR = "X110485291";
    private static final List<String> PARAGRAPHS = List.of("Administrative Daten", "Anamnese- und Befunddaten",
        "Nicht-medikamentöse und medikamentöse Behandlung", "Schulung", "Behandlungsplanung");
    private static final Set<String> DOCUMENT_TYPES = Set.of("EDMP_DEPRESSION_EE", "EDMP_DEPRESSION_EV");
    private static final String SEVERITY = "Schweregrad zu Beginn der aktuellen depressiven Episode";
    private static final String NO_EPISODE = "Aktuell keine depressive Episode";
    private static final Pattern PRUEFNUMMER = Pattern.compile("[XYZV]/108/\\d{2}(0[1-9]|1[012])/\\d{2}/[A-Za-z0-9]{3}");

    @Override
    protected String mioId() {
        return "dmpdepression";
    }

    @Override
    protected List<String> igNames() {
        return List.of("dmp_depression_V_1");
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
    void exampleIsAnEdmpDepressionLevelone(Path example) throws Exception {
        Document document = parse(example);
        Element root = document.getDocumentElement();
        assertEquals("levelone", root.getLocalName());
        assertEquals(CDA, root.getNamespaceURI());
        assertTrue(DOCUMENT_TYPES.contains(documentType(document)), example.getFileName() + ": " + documentType(document));
        assertEquals("08", first(document, SCIPHOX, "DMP_Kennzeichnung").getAttribute("V"), "DMP_Kennzeichnung Depression (IG eventCodeList)");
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
    void fiveParagraphsInSchemaOrderWithoutEmptyValues(Path example) throws Exception {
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

    /** observation texts of a parameter in a paragraph (by index) */
    private static List<String> texts(Document document, int paragraph, String parameter) {
        Element observations = first(elements(document, CDA, "paragraph").get(paragraph), SCIPHOX, "Beobachtungen");
        List<String> result = new ArrayList<>();
        for (Node n = observations.getFirstChild(); n != null; n = n.getNextSibling()) {
            if (n instanceof Element e && "Beobachtung".equals(e.getLocalName()) && parameter.equals(child(e, "Parameter").getAttribute("DN"))) {
                elements(e, SCIPHOX, "Ergebnistext").forEach(t -> result.add(t.getAttribute("V")));
            }
        }
        return result;
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void plausibilityRulesOfTheDepressionFields(Path example) throws Exception {
        Document document = parse(example);
        boolean ee = documentType(document).endsWith("_EE");
        List<String> findings = parameters(elements(document, CDA, "paragraph").get(1));
        assertTrue(findings.containsAll(List.of("Aktuelle Symptomatik - PHQ-9 Summenwert", SEVERITY, "Suizidalität eingeschätzt")), "required");
        Element score = elements(document, SCIPHOX, "Ergebniswert").stream().filter(e -> "{Punktzahl}".equals(e.getAttribute("U"))).findFirst().orElseThrow();
        int value = Integer.parseInt(score.getAttribute("V"));
        assertTrue(value >= 0 && value <= 27, "PHQ-9 0-27");
        List<String> severity = texts(document, 1, SEVERITY);
        assertEquals(1, severity.size());
        boolean noEpisode = NO_EPISODE.equals(severity.getFirst());
        assertFalse(ee && noEpisode, "no episode only in EV");
        assertEquals(!noEpisode, findings.contains("Dauer der aktuellen depressiven Episode"), "Dauer depends on the Schweregrad");
        List<String> training = parameters(elements(document, CDA, "paragraph").get(3));
        assertEquals(ee, training.contains("Bereits vor Einschreibung in das DMP an einer depressionsspezifischen Schulung teilgenommen"), "EE only");
        assertEquals(!ee, training.contains("Depressionsspezifische Schulung wahrgenommen"), "EV only");
        assertTrue(training.contains("Depressionsspezifische Schulung empfohlen (bei aktueller Dokumentation)"));
        if (!ee) {
            assertTrue(Set.of("Digitales Selbstmanagement-Programm", "Präsenzgruppenschulung", "Nein", "War aktuell nicht möglich",
                "Bei letzter Dokumentation keine Schulung empfohlen").containsAll(texts(document, 3, "Depressionsspezifische Schulung wahrgenommen")),
                "values of Tabelle 17");
        }
        assertTrue(texts(document, 0, "Einschreibung wegen").contains("Depression"));
    }

    @Test
    void fullExamplesFillEverySectionOfTheObjectPage() throws Exception {
        Document ee = parse(example("dmp-depression-ee-full.xml"));
        assertEquals("EDMP_DEPRESSION_EE", documentType(ee));
        List<Element> paragraphs = elements(ee, CDA, "paragraph");
        assertEquals(10, parameters(paragraphs.get(1)).size(), "every finding");
        assertEquals(List.of("Arterielle Hypertonie", "Fettstoffwechselstörung"), texts(ee, 1, "Begleiterkrankungen"), "multiple choice");
        assertEquals(2, parameters(paragraphs.get(2)).size());
        assertEquals(2, parameters(paragraphs.get(4)).size(), "Informationsangebote and Dokumentationsintervall");

        Document ev = parse(example("dmp-depression-ev-full.xml"));
        assertEquals("EDMP_DEPRESSION_EV", documentType(ev));
        assertEquals(10, parameters(elements(ev, CDA, "paragraph").get(1)).size());
        assertEquals(List.of("Präsenzgruppenschulung"), texts(ev, 3, "Depressionsspezifische Schulung wahrgenommen"));
    }

    @Test
    void minimalExampleUsesTheAlternatives() throws Exception {
        Document minimal = parse(example("dmp-depression-ev-minimal.xml"));
        assertEquals("EDMP_DEPRESSION_EV", documentType(minimal));
        assertEquals(List.of(NO_EPISODE), texts(minimal, 1, SEVERITY));
        assertEquals(List.of("Dokumentationsintervall"), parameters(elements(minimal, CDA, "paragraph").get(4)), "no Informationsangebote");
        String xml = Files.readString(example("dmp-depression-ev-minimal.xml"));
        assertFalse(xml.contains("<PFX") || xml.contains("<sciphox:WOP"), "optional header data omitted");
    }

    @Test
    void createdByUiExampleComesFromTheCreateMode() throws Exception {
        Path created = example("dmp-depression-created-by-ui.xml");
        Document document = parse(created);
        assertEquals("epa4all", first(document, SCIPHOX, "SoftwareName").getAttribute("V"));
        String bsnr = elements(first(document, CDA, "provider"), CDA, "id").stream()
            .filter(e -> "BSNR".equals(e.getAttribute("RT"))).findFirst().orElseThrow().getAttribute("EX");
        Element patientId = first(first(document, CDA, "patient"), CDA, "id");
        assertEquals(bsnr, patientId.getAttribute("RT"), "DMP-Fallnummer with the BSNR as root");
        assertEquals(bsnr, first(document, CDA, "id").getAttribute("RT"), "document id with the BSNR as root");
        assertTrue(Files.readString(created).contains("produced by the create mode of medunited.mio.dmpdepression"), "origin comment");
    }
}
