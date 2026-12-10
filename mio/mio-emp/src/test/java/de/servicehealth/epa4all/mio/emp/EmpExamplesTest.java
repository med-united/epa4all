package de.servicehealth.epa4all.mio.emp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import de.servicehealth.epa4all.mio.AbstractMioExampleTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.transform.stream.StreamSource;
import javax.xml.validation.Schema;
import javax.xml.validation.SchemaFactory;
import java.io.InputStream;
import java.net.URL;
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
 * eMP/AMTS examples: XML schema of gematik (AMTS_Document_v1_6.xsd from api-telematik), the validity criteria of
 * gemSpec_Info_AMTS that the schema cannot express, the codes of the KBV key tables (model/terminology.json) and the
 * content the Object Page shows.
 */
class EmpExamplesTest extends AbstractMioExampleTest {

    static final String NS = "http://ws.gematik.de/fa/amtss/AMTS_Document/v1.6";
    private static final String TEST_KVNR = "X110485291";
    private static final Path TERMINOLOGY = Path.of("src/main/ui5/medunited/mio/emp/model/terminology.json");

    @Override
    protected String mioId() {
        return "emp";
    }

    @Override
    protected List<String> igNames() {
        return List.of("emp");
    }

    @Override
    protected String uploadContentType() {
        return "application/xml";
    }

    /** not FHIR */
    @Override
    protected String bundleProfilePrefix() {
        return null;
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void exampleValidatesAgainstGematikSchema(Path example) throws Exception {
        URL xsd = getClass().getClassLoader().getResource("fa/amtss/AMTS_Document_v1_6.xsd");
        assertNotNull(xsd, "AMTS_Document_v1_6.xsd not on the classpath (api-telematik)");
        SchemaFactory factory = SchemaFactory.newInstance(XMLConstants.W3C_XML_SCHEMA_NS_URI);
        Schema schema = factory.newSchema(xsd);
        try (InputStream is = Files.newInputStream(example)) {
            schema.newValidator().validate(new StreamSource(is));
        }
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void everyExampleBelongsToTheTestPatient(Path example) throws Exception {
        Element patient = only(parse(example).getDocumentElement(), "P");
        assertEquals(TEST_KVNR, patient.getAttribute("egk"));
        assertEquals("Musterfrau-Test", patient.getAttribute("f"));
        assertEquals("19871123", patient.getAttribute("b"));
        assertEquals("W", patient.getAttribute("s"));
    }

    /** Validity criteria of gemSpec_Info_AMTS (chapter of AMTS_Document_v1_6.xsd) that the XSD does not check. */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void exampleMeetsTheValidityCriteria(Path example) throws Exception {
        Element mp = parse(example).getDocumentElement();
        Element author = only(mp, "A");
        assertEquals(1, Set.of("lanr", "idf", "kik").stream().filter(author::hasAttribute).count(),
            "A: exactly one of lanr, idf, kik");
        List<Element> blocks = children(mp, "S");
        assertFalse(blocks.isEmpty(), "at least one block");
        for (int i = 0; i < blocks.size(); i++) {
            Element block = blocks.get(i);
            assertFalse(block.hasAttribute("t") && block.hasAttribute("c"), "S: not both t and c");
            if (i > 0) {
                assertTrue(block.hasAttribute("t") || block.hasAttribute("c"), "S from the 2nd block on: t or c");
            }
            pair(block, "c", "cs");
            for (Element m : children(block, "M")) {
                pair(m, "p", "ps");
                pair(m, "f", "fs");
                pair(m, "du", "dus");
                assertFalse(m.hasAttribute("f") && m.hasAttribute("fd"), "M: not both f and fd");
                assertFalse(m.hasAttribute("du") && m.hasAttribute("dud"), "M: not both du and dud");
                if (m.hasAttribute("p")) {
                    assertFalse(m.hasAttribute("a") || m.hasAttribute("f") || !children(m, "W").isEmpty(),
                        "M with PZN: no a, f, W");
                }
                if (m.hasAttribute("t")) {
                    for (String time : List.of("m", "d", "v", "h")) {
                        assertFalse(m.hasAttribute(time), "M: free text dosage t and " + time);
                    }
                }
                for (Element w : children(m, "W")) {
                    assertFalse(w.hasAttribute("s") && w.hasAttribute("gwe"), "W: not both s and gwe");
                }
                for (String text : List.of("i", "r", "x")) {
                    assertTrue(tildes(m.getAttribute(text)) <= 1, "M/@" + text + ": at most one ~");
                }
            }
        }
        Element observation = optional(mp, "O");
        if (observation != null) {
            for (String[] p : new String[][] {{"ai", "aid"}, {"p", "pd"}, {"b", "bd"}, {"w", "wd"}, {"h", "hd"}, {"c", "cd"}, {"x", "xd"}}) {
                pair(observation, p[0], p[1]);
            }
            assertFalse(!observation.hasAttribute("c") && observation.hasAttribute("cda"), "O: cda only with c");
        }
    }

    /** Codes of the examples are in the key tables the Object Page uses for display. */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void codesAreInTheKeyTables(Path example) throws Exception {
        JsonNode terminology = new ObjectMapper().readTree(TERMINOLOGY.toFile());
        Element mp = parse(example).getDocumentElement();
        for (Element block : children(mp, "S")) {
            if (block.hasAttribute("c")) {
                assertTrue(terminology.path("headings").has(block.getAttribute("c")), "heading " + block.getAttribute("c"));
            }
            for (Element m : children(block, "M")) {
                if (m.hasAttribute("f")) {
                    assertTrue(terminology.path("doseForms").has(m.getAttribute("f")), "dose form " + m.getAttribute("f"));
                }
                if (m.hasAttribute("du")) {
                    assertTrue(terminology.path("doseUnits").has(m.getAttribute("du")), "dose unit " + m.getAttribute("du"));
                }
            }
        }
    }

    @Test
    void terminologyHasTheKeyTablesOfTheBmp() throws Exception {
        JsonNode terminology = new ObjectMapper().readTree(TERMINOLOGY.toFile());
        assertEquals("Bedarfsmedikation", terminology.path("headings").path("411").asText());
        assertEquals("Tabletten", terminology.path("doseForms").path("TAB").path("name").asText());
        assertEquals("Stück", terminology.path("doseUnits").path("1").asText());
        assertEquals("1.2.276.0.76.3.1.1.5.2.41", terminology.path("source").path("doseUnits").path("oid").asText());
    }

    @Test
    void fullExampleFillsEverySectionOfTheObjectPage() throws Exception {
        Element mp = parse(example("emp-full.xml")).getDocumentElement();
        assertNotNull(optional(mp, "O"), "section Parameter");
        assertFalse(children(mp, "U").isEmpty(), "section Allergien");
        List<Element> entries = new ArrayList<>();
        children(mp, "S").forEach(s -> entries.addAll(children(s, null)));
        assertTrue(entries.stream().anyMatch(e -> "M".equals(e.getLocalName()) && "false".equals(e.getAttribute("hi"))), "current medication");
        assertTrue(entries.stream().anyMatch(e -> "true".equals(e.getAttribute("hi"))), "section Historisierte Medikation");
        assertTrue(entries.stream().anyMatch(e -> "R".equals(e.getLocalName())), "compounding");
        assertTrue(entries.stream().anyMatch(e -> "X".equals(e.getLocalName())), "free text line");
        assertTrue(entries.stream().anyMatch(e -> e.hasAttribute("p")), "entry with PZN");
        assertTrue(entries.stream().anyMatch(e -> !children(e, "W").isEmpty()), "entry with active ingredient");
    }

    @Test
    void minimalExampleHasOnlyTheRequiredParts() throws Exception {
        Element mp = parse(example("emp-minimal.xml")).getDocumentElement();
        assertEquals(null, optional(mp, "O"));
        assertTrue(children(mp, "U").isEmpty());
        assertEquals(1, children(mp, "S").size());
    }

    @Test
    void pharmacyExampleIsUpdatedByAPharmacy() throws Exception {
        Element author = only(parse(example("emp-pharmacy.xml")).getDocumentElement(), "A");
        assertTrue(Pattern.matches("\\d{7}", author.getAttribute("idf")));
    }

    private static void pair(Element element, String attribute, String required) {
        assertEquals(element.hasAttribute(attribute), element.hasAttribute(required),
            element.getLocalName() + ": " + attribute + " and " + required + " only together");
    }

    private static long tildes(String value) {
        return value.chars().filter(c -> c == '~').count();
    }

    private Path example(String name) throws Exception {
        return examples().stream().filter(p -> p.getFileName().toString().equals(name)).findFirst().orElseThrow();
    }

    static Document parse(Path example) throws Exception {
        DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
        factory.setNamespaceAware(true);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        Document document = factory.newDocumentBuilder().parse(example.toFile());
        assertEquals(NS, document.getDocumentElement().getNamespaceURI());
        assertEquals("MP", document.getDocumentElement().getLocalName());
        return document;
    }

    /** child elements in the AMTS namespace, all if name is null */
    static List<Element> children(Element parent, String name) {
        List<Element> result = new ArrayList<>();
        NodeList nodes = parent.getChildNodes();
        for (int i = 0; i < nodes.getLength(); i++) {
            if (nodes.item(i) instanceof Element e && NS.equals(e.getNamespaceURI())
                && (name == null || name.equals(e.getLocalName()))) {
                result.add(e);
            }
        }
        return result;
    }

    private static Element optional(Element parent, String name) {
        List<Element> list = children(parent, name);
        assertTrue(list.size() <= 1, "at most one " + name);
        return list.isEmpty() ? null : list.getFirst();
    }

    private static Element only(Element parent, String name) {
        List<Element> list = children(parent, name);
        assertEquals(1, list.size(), "expected exactly one " + name);
        return list.getFirst();
    }
}
