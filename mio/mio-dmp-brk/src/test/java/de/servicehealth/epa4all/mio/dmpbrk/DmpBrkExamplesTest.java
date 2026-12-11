package de.servicehealth.epa4all.mio.dmpbrk;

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
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Examples of the eDMP Brustkrebs (KBV CDA R1 "levelone" with SCIPHOX observations, not FHIR): Erstdokumentation
 * (DMP_BRK_EE) and Folgedokumentation (DMP_BRK_EF) with different paragraphs.
 * The KBV XML schema itself is not part of the repository; see SPEC.md (Beispieldaten) for the xmllint check.
 */
class DmpBrkExamplesTest extends AbstractMioExampleTest {

    private static final String CDA = "urn::hl7-org/cda";
    private static final String SCIPHOX = "urn::sciphox-org/sciphox";
    private static final String TEST_KVNR = "X110485291";
    /** paragraphs per document type in the order of the KBV examples; optional paragraphs may be missing */
    private static final Map<String, List<String>> PARAGRAPHS = Map.of(
        "DMP_BRK_EE", List.of("Einschreibung", "Anamnese und Behandlungsstatus des Primärtumors/kontralateralen Brustkrebses",
            "Aktueller Befundstatus des Primärtumors/kontralateralen Brustkrebses",
            "Behandlung des Primärtumors/kontralateralen Brustkrebses", "Befunde und Therapie von Fernmetastasen",
            "Sonstige Befunde", "Behandlungsplanung"),
        "DMP_BRK_EF", List.of("Einschreibung erfolgte wegen",
            "Behandlungsstatus nach operativer Therapie des Primärtumors/kontralateralen Brustkrebses (adjuvante Therapie)",
            "Seit der letzten Dokumentation neu aufgetretene Ereignisse",
            "Behandlung bei fortgeschrittener Erkrankung (lokoregionäres Rezidiv/Fernmetastasen)", "Sonstige Befunde",
            "Behandlungsplanung"));
    /** paragraphs with at least one required field */
    private static final Set<String> REQUIRED = Set.of("Einschreibung", "Einschreibung erfolgte wegen",
        "Seit der letzten Dokumentation neu aufgetretene Ereignisse", "Sonstige Befunde", "Behandlungsplanung");
    private static final Set<String> DOCUMENT_TYPES = PARAGRAPHS.keySet();
    /** kbv-software-pruefnummer-typ of DMP_Brustkrebs_software_ssu.xsd (area 101) */
    private static final Pattern PRUEFNUMMER = Pattern.compile("[XYZV]/101/\\d{2}(0[1-9]|1[012])/\\d{2}/[A-Za-z0-9]{3}");

    @Override
    protected String mioId() {
        return "dmpbrk";
    }

    @Override
    protected List<String> igNames() {
        return List.of("dmp_brk_V_4");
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
    void exampleIsAnEdmpBrkLevelone(Path example) throws Exception {
        Document document = parse(example);
        Element root = document.getDocumentElement();
        assertEquals("levelone", root.getLocalName());
        assertEquals(CDA, root.getNamespaceURI());
        assertTrue(DOCUMENT_TYPES.contains(documentType(document)), example.getFileName() + ": " + documentType(document));
        assertEquals("02", first(document, SCIPHOX, "DMP_Kennzeichnung").getAttribute("V"), "DMP_Kennzeichnung BRK (IG eventCodeList)");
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
    void paragraphsOfTheDocumentKindInOrderWithoutEmptyValues(Path example) throws Exception {
        Document document = parse(example);
        List<String> expected = PARAGRAPHS.get(documentType(document));
        List<String> captions = elements(document, CDA, "caption_cd").stream().map(e -> e.getAttribute("DN")).toList();
        assertEquals(expected.stream().filter(captions::contains).toList(), captions, "paragraphs of the kind, in order");
        assertTrue(captions.containsAll(REQUIRED.stream().filter(expected::contains).toList()), "required paragraphs: " + captions);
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

    @Test
    void fullExamplesFillEverySectionOfTheObjectPage() throws Exception {
        Document ee = parse(example("dmp-brk-ee-full.xml"));
        assertEquals("DMP_BRK_EE", documentType(ee));
        List<Element> paragraphs = elements(ee, CDA, "paragraph");
        assertEquals(6, paragraphs.size());
        assertEquals(List.of("TNM-Klassifizierung", "T", "N", "M",
            "Hormonrezeptorstatus Östrogen und/oder Progesteron (gemäß Immunreaktiver Score [IRS])"), parameters(paragraphs.get(2)));
        assertTrue(parameters(paragraphs.get(4)).containsAll(List.of("Symptomatisches Lymphödem", "Körpergröße", "Körpergewicht")));

        Document ef = parse(example("dmp-brk-ef-full.xml"));
        assertEquals("DMP_BRK_EF", documentType(ef));
        assertEquals(PARAGRAPHS.get("DMP_BRK_EF"), elements(ef, CDA, "caption_cd").stream().map(e -> e.getAttribute("DN")).toList(),
            "all six paragraphs of the Folgedokumentation");
        Element metastases = elements(ef, SCIPHOX, "Beobachtung").stream()
            .filter(o -> child(o, "Parameter").getAttribute("DN").startsWith("Lokalisation von Fernmetastasen")).findFirst().orElseThrow();
        assertNotNull(child(metastases, "Ergebnistext"), "result texts and ...");
        assertNotNull(child(metastases, "Zeitpunkt_dttm"), "... a date in one observation");
    }

    @Test
    void metastasesExampleHasTheFernmetastasenParagraphAndAYearOnly() throws Exception {
        Document document = parse(example("dmp-brk-ee-metastases.xml"));
        List<String> captions = elements(document, CDA, "caption_cd").stream().map(e -> e.getAttribute("DN")).toList();
        assertTrue(captions.contains("Befunde und Therapie von Fernmetastasen"));
        assertFalse(captions.contains("Aktueller Befundstatus des Primärtumors/kontralateralen Brustkrebses"), "conditional paragraph left out");
        assertTrue(Files.readString(example("dmp-brk-ee-metastases.xml")).contains("<sciphox:Zeitpunkt_dttm V=\"2019\"/>"),
            "date of the primary tumour as year (JJJJ)");
    }

    @Test
    void minimalExampleUsesTheAlternatives() throws Exception {
        Document minimal = parse(example("dmp-brk-ef-minimal.xml"));
        assertEquals("DMP_BRK_EF", documentType(minimal));
        assertEquals(4, elements(minimal, CDA, "paragraph").size(), "only the paragraphs with required fields");
        assertTrue(elements(minimal, SCIPHOX, "Zeitpunkt_dttm").isEmpty(), "no events: \"Nein\" instead of dates");
    }

    @Test
    void createdByUiExampleComesFromTheCreateMode() throws Exception {
        Path created = example("dmp-brk-created-by-ui.xml");
        Document document = parse(created);
        assertEquals("epa4all", first(document, SCIPHOX, "SoftwareName").getAttribute("V"));
        String bsnr = elements(first(document, CDA, "provider"), CDA, "id").stream()
            .filter(e -> "BSNR".equals(e.getAttribute("RT"))).findFirst().orElseThrow().getAttribute("EX");
        Element patientId = first(first(document, CDA, "patient"), CDA, "id");
        assertEquals(bsnr, patientId.getAttribute("RT"), "DMP-Fallnummer with the BSNR as root");
        assertEquals(bsnr, first(document, CDA, "id").getAttribute("RT"), "document id with the BSNR as root");
        assertTrue(Files.readString(created).contains("produced by the create mode of medunited.mio.dmpbrk"), "origin comment");
    }
}
