package de.servicehealth.epa4all.mio.nfd;

import de.servicehealth.epa4all.mio.AbstractMioExampleTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.transform.stream.StreamSource;
import javax.xml.validation.Schema;
import javax.xml.validation.SchemaFactory;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Examples of the Notfalldatensatz: valid against the gematik schema NFD_Document_v1_4.xsd (from api-telematik),
 * test patient, content of the Object Page sections. The NFD is no FHIR document (no HAPI checks).
 */
class NfdExamplesTest extends AbstractMioExampleTest {

    static final String NFD_NS = "http://ws.gematik.de/fa/nfds/NFD_Document/v1.4";
    static final String NFDM_NS = "http://ws.gematik.de/fa/nfds/common/NFDM_Common/v1.1";
    static final String DS_NS = "http://www.w3.org/2000/09/xmldsig#";
    private static final String TEST_KVNR = "X110485291";

    @Override
    protected String mioId() {
        return "nfd";
    }

    @Override
    protected List<String> igNames() {
        return List.of("nfd");
    }

    @Override
    protected String uploadContentType() {
        return "application/xml";
    }

    @Override
    protected String bundleProfilePrefix() {
        return null;
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void exampleIsValidAgainstTheGematikSchema(Path example) throws Exception {
        URL xsd = getClass().getClassLoader().getResource("fa/nfds/NFD_Document_v1_4.xsd");
        assertNotNull(xsd, "fa/nfds/NFD_Document_v1_4.xsd (api-telematik) not on the test classpath");
        SchemaFactory factory = SchemaFactory.newInstance(XMLConstants.W3C_XML_SCHEMA_NS_URI);
        Schema schema = factory.newSchema(xsd);
        schema.newValidator().validate(new StreamSource(example.toFile()));
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void exampleIsAnUnsignedNfd140OfTheTestPatient(Path example) throws Exception {
        Element root = parse(example).getDocumentElement();
        assertEquals(NFD_NS, root.getNamespaceURI());
        assertEquals("NFD_Document", root.getLocalName());
        assertEquals("1.4.0", root.getAttribute("NFD_Version"));
        Element notfalldaten = child(root, NFD_NS, "Notfalldaten");
        assertEquals("1.2.276.0.76.7.8", notfalldaten.getAttribute("ID_NFD"));
        assertFalse(notfalldaten.getAttribute("NFD_letzte_Aktualisierung_date").isEmpty());
        Element versicherter = child(child(notfalldaten, NFD_NS, "NFD_Versicherter"), NFDM_NS, "Versicherter");
        assertEquals(TEST_KVNR, text(versicherter, NFDM_NS, "Versicherten_ID"), example.getFileName() + " must use the test KVNR");
        assertEquals("Musterfrau-Test", text(versicherter, NFDM_NS, "Nachname"));
        assertEquals("19871123", text(versicherter, NFDM_NS, "Geburtsdatum"));
        assertNotNull(child(notfalldaten, NFD_NS, "NFD_Versicherter_Einwilligung"), "consent is mandatory");
        Element signature = child(root, NFD_NS, "SignatureArzt");
        assertEquals(0, signature.getElementsByTagNameNS(DS_NS, "Signature").getLength(),
            "examples are unsigned (fictitious data, no QES)");
    }

    @Test
    void fullExampleFillsEverySectionOfTheObjectPage() throws Exception {
        Element notfalldaten = child(parse(example("nfd-full.xml")).getDocumentElement(), NFD_NS, "Notfalldaten");
        Element befunde = child(notfalldaten, NFD_NS, "NFD_Befunddaten");
        assertEquals(3, children(befunde, NFD_NS, "Diagnosen").size(), "section Diagnosen");
        assertEquals(3, children(notfalldaten, NFD_NS, "NFD_Medikationseintrag").size(), "section Medikation");
        assertEquals(2, children(befunde, NFD_NS, "Allergien_Unvertraeglichkeiten").size(), "section Allergien");
        Element hinweise = child(befunde, NFD_NS, "Besondere_Hinweise");
        for (String kind : List.of("Schwangerschaft", "Implantate", "Kommunikationsstoerungen", "Weglaufgefaehrdung", "Sonstige_Hinweise")) {
            assertFalse(children(hinweise, NFD_NS, kind).isEmpty(), "Besondere Hinweise: " + kind);
        }
        assertNotNull(child(notfalldaten, NFD_NS, "NFD_Freiwillige_Zusatzinformationen"), "section Zusatzinformationen");
        Element versicherter = child(notfalldaten, NFD_NS, "NFD_Versicherter");
        assertEquals(2, children(versicherter, NFD_NS, "NFD_Behandelnder_Arzt_Institution").size(), "section Kontakte");
        assertNotNull(child(versicherter, NFD_NS, "NFD_Benachrichtigungskontakt"), "section Kontakte");
    }

    @Test
    void minimalExampleHasOnlyTheMandatoryPartsAndOneRezeptur() throws Exception {
        Element notfalldaten = child(parse(example("nfd-minimal.xml")).getDocumentElement(), NFD_NS, "Notfalldaten");
        Element befunde = child(notfalldaten, NFD_NS, "NFD_Befunddaten");
        assertEquals(1, children(befunde, NFD_NS, "Diagnosen").size());
        assertTrue(children(befunde, NFD_NS, "Allergien_Unvertraeglichkeiten").isEmpty());
        assertTrue(children(befunde, NFD_NS, "Besondere_Hinweise").isEmpty());
        assertTrue(children(notfalldaten, NFD_NS, "NFD_Freiwillige_Zusatzinformationen").isEmpty());
        Element medikation = child(notfalldaten, NFD_NS, "NFD_Medikationseintrag");
        assertFalse(child(medikation, NFD_NS, "R").getAttribute("t").isEmpty(), "Rezeptur (R) instead of M");
    }

    private Path example(String name) throws Exception {
        return examples().stream().filter(p -> p.getFileName().toString().equals(name)).findFirst().orElseThrow();
    }

    private static Document parse(Path example) throws Exception {
        DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
        factory.setNamespaceAware(true);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        return factory.newDocumentBuilder().parse(Files.newInputStream(example));
    }

    private static List<Element> children(Element parent, String namespace, String localName) {
        List<Element> result = new ArrayList<>();
        for (Node n = parent.getFirstChild(); n != null; n = n.getNextSibling()) {
            if (n instanceof Element e && namespace.equals(e.getNamespaceURI()) && localName.equals(e.getLocalName())) {
                result.add(e);
            }
        }
        return result;
    }

    private static Element child(Element parent, String namespace, String localName) {
        List<Element> list = children(parent, namespace, localName);
        assertFalse(list.isEmpty(), "missing " + localName + " in " + parent.getLocalName());
        return list.getFirst();
    }

    private static String text(Element parent, String namespace, String localName) {
        return child(parent, namespace, localName).getTextContent().trim();
    }
}
