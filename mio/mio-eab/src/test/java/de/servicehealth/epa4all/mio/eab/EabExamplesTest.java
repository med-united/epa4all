package de.servicehealth.epa4all.mio.eab;

import de.servicehealth.epa4all.mio.AbstractMioExampleTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import org.xml.sax.SAXException;

import javax.xml.XMLConstants;
import javax.xml.namespace.NamespaceContext;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.transform.dom.DOMSource;
import javax.xml.transform.stream.StreamSource;
import javax.xml.validation.Schema;
import javax.xml.validation.SchemaFactory;
import javax.xml.xpath.XPath;
import javax.xml.xpath.XPathConstants;
import javax.xml.xpath.XPathFactory;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.Iterator;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Examples of the eArztbrief: gematik DischargeLetterContainer (PHR_Common.xsd of api-xds) with a PDF/A and a
 * VHitG 1.50 CDA R2 (HL7 CDA schema in src/test/resources/cda-schema). No FHIR, so no HAPI checks.
 */
class EabExamplesTest extends AbstractMioExampleTest {

    private static final String PHR = "http://ws.gematik.de/fa/phr/v1.1";
    private static final String V3 = "urn:hl7-org:v3";
    private static final String TEST_KVNR = "X110485291";

    @Override
    protected String mioId() {
        return "eab";
    }

    @Override
    protected List<String> igNames() {
        return List.of("eab");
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
    void containerIsValidAgainstPhrCommon(Path example) throws Exception {
        URL xsd = getClass().getClassLoader().getResource("schema/PHR_Common.xsd");
        assertNotNull(xsd, "PHR_Common.xsd of api-xds");
        validate(schema(xsd), parse(Files.readAllBytes(example)), example + " (container)");
        Document container = parse(Files.readAllBytes(example));
        assertEquals(PHR, container.getDocumentElement().getNamespaceURI());
        assertEquals("DischargeLetterContainer", container.getDocumentElement().getLocalName());
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void cdaIsValidCdaR2(Path example) throws Exception {
        URL xsd = getClass().getClassLoader().getResource("cda-schema/infrastructure/cda/CDA.xsd");
        assertNotNull(xsd, "HL7 CDA R2 schema in src/test/resources/cda-schema");
        validate(schema(xsd), cda(example), example + " (CDA)");
        assertEquals("POCD_HD000040", string(cda(example), "/h:ClinicalDocument/h:typeId/@extension"));
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void pdfIsPdfA(Path example) throws Exception {
        byte[] pdf = Base64.getMimeDecoder().decode(element(parse(Files.readAllBytes(example)), "PDF").getTextContent());
        assertEquals("%PDF-", new String(pdf, 0, 5, StandardCharsets.ISO_8859_1));
        assertTrue(new String(pdf, StandardCharsets.ISO_8859_1).contains("<pdfaid:part>"), example + ": PDF/A identification (XMP)");
    }

    /** KBV Anforderungskatalog eArztbrief P41-02: patient and insurance data the receiving PVS needs. */
    @ParameterizedTest
    @MethodSource("exampleSource")
    void headerHasTheKbvPatientAndInsuranceData(Path example) throws Exception {
        Document cda = cda(example);
        String patientRole = "/h:ClinicalDocument/h:recordTarget/h:patientRole";
        assertEquals(TEST_KVNR, string(cda, patientRole + "/h:id[@root='1.2.276.0.76.4.8']/@extension"), "Versicherten-ID");
        assertEquals("Erika", string(cda, patientRole + "/h:patient/h:name/h:given"));
        assertEquals("Musterfrau-Test", string(cda, patientRole + "/h:patient/h:name/h:family"));
        assertEquals("19871123", string(cda, patientRole + "/h:patient/h:birthTime/@value"));
        assertFalse(string(cda, patientRole + "/h:addr/h:postalCode").isBlank(), "PLZ");
        String insurance = "/h:ClinicalDocument/h:participant[@typeCode='HLD']/h:associatedEntity[@classCode='POLHOLD']";
        assertFalse(string(cda, insurance + "/h:code/h:translation[@codeSystem='2.16.840.1.113883.3.7.1.1']/@code").isBlank(), "Versichertenart");
        assertFalse(string(cda, insurance + "/h:scopingOrganization/h:id[@root='1.2.276.0.76.4.5']/@extension").isBlank(), "Kostentraegerkennung");
        assertFalse(string(cda, "/h:ClinicalDocument/h:author/h:assignedAuthor/h:representedOrganization/h:name").isBlank(), "sender organization");
        assertFalse(string(cda, "/h:ClinicalDocument/h:custodian/h:assignedCustodian/h:representedCustodianOrganization/h:name").isBlank());
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void containerLevelMatchesTheBody(Path example) throws Exception {
        Element cdaElement = element(parse(Files.readAllBytes(example)), "CDA");
        Document cda = cda(example);
        String expected = nodes(cda, "//h:nonXMLBody").getLength() > 0 ? "1" : nodes(cda, "//h:structuredBody//h:entry").getLength() > 0 ? "3" : "2";
        assertEquals(expected, cdaElement.getAttributeNS(PHR, "level"));
    }

    @Test
    void fullExampleFillsEverySectionOfTheObjectPage() throws Exception {
        Document cda = cda(example("eab-consultation-full.xml"));
        assertEquals(5, nodes(cda, "//h:structuredBody/h:component/h:section/h:text").getLength(), "section Inhalt");
        NodeList diagnoses = nodes(cda, "//h:section/h:entry/h:observation/h:value[starts-with(@codeSystem, '1.2.276.0.76.5.')]");
        assertEquals(3, diagnoses.getLength(), "section Diagnosen");
        for (int i = 0; i < diagnoses.getLength(); i++) {
            String reference = string((Element) diagnoses.item(i), "h:originalText/h:reference/@value");
            assertEquals(1, nodes(cda, "//h:content[@ID='" + reference.substring(1) + "']").getLength(), reference + " resolves");
            assertFalse(string((Element) diagnoses.item(i), "h:qualifier/h:value/@code").isBlank(), "Diagnosesicherheit");
        }
        assertEquals(1, nodes(cda, "/h:ClinicalDocument/h:informationRecipient").getLength(), "Empfaenger");
        assertEquals(1, nodes(cda, "/h:ClinicalDocument/h:legalAuthenticator").getLength(), "Unterzeichner");
        assertEquals("APND", string(cda, "/h:ClinicalDocument/h:relatedDocument/@typeCode"), "Bezug");
    }

    @Test
    void dischargeExampleHasRecipientsAndStay() throws Exception {
        Document cda = cda(example("eab-discharge.xml"));
        assertEquals("34106-5", string(cda, "/h:ClinicalDocument/h:code/@code"));
        assertEquals(1, nodes(cda, "/h:ClinicalDocument/h:informationRecipient[@typeCode='TRC']").getLength(), "Kopie an");
        assertEquals("20051212", string(cda, "/h:ClinicalDocument/h:componentOf/h:encompassingEncounter/h:effectiveTime/h:low/@value"));
    }

    @Test
    void headerOnlyExampleHasNoMedicalContentInTheCda() throws Exception {
        Document cda = cda(example("eab-header-only.xml"));
        assertEquals(0, nodes(cda, "//h:structuredBody").getLength());
        assertEquals("application/pdf", string(cda, "/h:ClinicalDocument/h:component/h:nonXMLBody/h:text/@mediaType"));
        assertEquals("1.2.276.0.76.3.1.13.10", string(cda, "/h:ClinicalDocument/h:templateId/@root"));
    }

    // ---- helpers ----

    private Path example(String name) throws Exception {
        return examples().stream().filter(p -> p.getFileName().toString().equals(name)).findFirst().orElseThrow();
    }

    private static Document parse(byte[] xml) throws Exception {
        DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
        factory.setNamespaceAware(true);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        return factory.newDocumentBuilder().parse(new ByteArrayInputStream(xml));
    }

    private static Element element(Document container, String localName) {
        NodeList list = container.getElementsByTagNameNS(PHR, localName);
        assertEquals(1, list.getLength(), localName);
        return (Element) list.item(0);
    }

    /** The CDA of the container, decoded from base64. */
    private static Document cda(Path example) throws Exception {
        byte[] cda = Base64.getMimeDecoder().decode(element(parse(Files.readAllBytes(example)), "CDA").getTextContent());
        return parse(cda);
    }

    private static Schema schema(URL xsd) throws SAXException, IOException {
        SchemaFactory factory = SchemaFactory.newInstance(XMLConstants.W3C_XML_SCHEMA_NS_URI);
        return factory.newSchema(new StreamSource(xsd.openStream(), xsd.toExternalForm()));
    }

    private static void validate(Schema schema, Document document, String what) throws IOException {
        try {
            schema.newValidator().validate(new DOMSource(document));
        } catch (SAXException e) {
            throw new AssertionError(what + " is not schema valid: " + e.getMessage(), e);
        }
    }

    private static XPath xpath() {
        XPath xpath = XPathFactory.newInstance().newXPath();
        xpath.setNamespaceContext(new NamespaceContext() {
            @Override
            public String getNamespaceURI(String prefix) {
                return "h".equals(prefix) ? V3 : XMLConstants.NULL_NS_URI;
            }

            @Override
            public String getPrefix(String namespaceURI) {
                return null;
            }

            @Override
            public Iterator<String> getPrefixes(String namespaceURI) {
                return null;
            }
        });
        return xpath;
    }

    private static String string(Object node, String expression) throws Exception {
        return ((String) xpath().evaluate(expression, node, XPathConstants.STRING)).trim();
    }

    private static NodeList nodes(Object node, String expression) throws Exception {
        return (NodeList) xpath().evaluate(expression, node, XPathConstants.NODESET);
    }
}
