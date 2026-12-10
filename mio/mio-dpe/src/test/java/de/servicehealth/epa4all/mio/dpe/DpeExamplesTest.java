package de.servicehealth.epa4all.mio.dpe;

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
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Examples of the Datensatz Persoenliche Erklaerungen: the common checks of {@link AbstractMioExampleTest}
 * (no FHIR, MIME type of ig-dpe.json) plus validation against DPE_Document.xsd 1.1.0 (copied from
 * api-telematik fa/nfds to src/test/resources/xsd) and the content the Object Page shows.
 */
class DpeExamplesTest extends AbstractMioExampleTest {

    private static final String DPE = "http://ws.gematik.de/fa/nfds/DPE_Document/v1.1";
    private static final String NFDM = "http://ws.gematik.de/fa/nfds/common/NFDM_Common/v1.1";
    private static final String TEST_KVNR = "X110485291";

    @Override
    protected String mioId() {
        return "dpe";
    }

    @Override
    protected List<String> igNames() {
        return List.of("dpe");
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
    void exampleValidatesAgainstDpeSchema(Path example) throws Exception {
        URL xsd = getClass().getClassLoader().getResource("xsd/nfds/DPE_Document.xsd");
        assertNotNull(xsd);
        SchemaFactory factory = SchemaFactory.newInstance(XMLConstants.W3C_XML_SCHEMA_NS_URI);
        factory.setProperty(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        factory.setProperty(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "file,jar");
        Schema schema = factory.newSchema(xsd);
        schema.newValidator().validate(new StreamSource(example.toFile()));
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void everyExampleBelongsToTheTestPatient(Path example) throws Exception {
        Document document = parse(example);
        assertEquals(TEST_KVNR, text(document, NFDM, "Versicherten_ID"), example.getFileName().toString());
        assertEquals("19871123", text(document, NFDM, "Geburtsdatum"));
        assertEquals("W", text(document, NFDM, "Geschlecht"));
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void everyExampleHasAtLeastOneDeclaration(Path example) throws Exception {
        Document document = parse(example);
        assertTrue(count(document, "DPE_Gewebe_Organspendeerklaerung") + count(document, "DPE_Vorsorgevollmacht")
            + count(document, "DPE_Patientenverfuegung") > 0, example.getFileName().toString());
        Element declarations = (Element) document.getElementsByTagNameNS(DPE, "Persoenliche_Erklaerungen").item(0);
        assertEquals("1.2.276.0.76.7.9", declarations.getAttribute("ID_DPE"));
    }

    @Test
    void fullExampleFillsEverySectionOfTheObjectPage() throws Exception {
        Document document = parse(example("dpe-full.xml"));
        for (String section : List.of("DPE_Versicherter_Einwilligung", "DPE_Gewebe_Organspendeerklaerung",
            "DPE_Vorsorgevollmacht", "DPE_VV_Bevollmaechtigter", "DPE_Patientenverfuegung",
            "DPE_GO_Ablageort", "DPE_VV_Ablageort", "DPE_PV_Ablageort", "DPE_VV_E-Mail", "DPE_VV_Faxnummer")) {
            assertEquals(1, count(document, section), section);
        }
    }

    @Test
    void variantsOmitOptionalParts() throws Exception {
        Document minimal = parse(example("dpe-minimal.xml"));
        assertEquals(0, count(minimal, "DPE_Gewebe_Organspendeerklaerung") + count(minimal, "DPE_Vorsorgevollmacht"));
        assertEquals(0, count(minimal, "DPE_PV_Ablageort"));
        Document withoutConsent = parse(example("dpe-without-consent.xml"));
        assertEquals(0, count(withoutConsent, "DPE_Versicherter_Einwilligung"));
        assertEquals(0, count(withoutConsent, "DPE_VV_E-Mail"));
    }

    /** Output of the create mode (templates + XMLModel, test cards of mio-common): consent from the cards, no empty elements. */
    @Test
    void createdExampleContainsConsentFromTheCardsAndNoEmptyElements() throws Exception {
        Path created = example("dpe-created-by-ui.xml");
        Document document = parse(created);
        assertEquals(1, count(document, "DPE_Versicherter_Einwilligung"), "the create mode always records the consent");
        assertFalse(text(document, DPE, "DPE_VE_Arzt_Nachname").isBlank());
        assertFalse(text(document, DPE, "DPE_VE_Arzt_Vorname").isBlank());
        Element consentAddress = (Element) ((Element) document.getElementsByTagNameNS(DPE, "DPE_VE_Ablageort").item(0))
            .getElementsByTagNameNS(NFDM, "Adresse").item(0);
        for (String part : List.of("Postleitzahl", "Ort", "Strasse", "Hausnummer")) {
            assertFalse(consentAddress.getElementsByTagNameNS(NFDM, part).item(0).getTextContent().isBlank(), part);
        }
        Element declarations = (Element) document.getElementsByTagNameNS(DPE, "Persoenliche_Erklaerungen").item(0);
        assertTrue(declarations.getAttribute("DPE_letzte_Aktualisierung_time").matches("\\d{2}:\\d{2}:\\d{2}"));
        String xml = Files.readString(created);
        assertFalse(xml.matches("(?s).*<([\\w:-]+)[^>]*>\\s*</\\1>.*"), "no empty elements");
        assertFalse(xml.contains("{{"), "no unfilled placeholders");
    }

    private Path example(String name) throws Exception {
        return examples().stream().filter(p -> p.getFileName().toString().equals(name)).findFirst().orElseThrow();
    }

    private static Document parse(Path example) throws Exception {
        DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
        factory.setNamespaceAware(true);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        return factory.newDocumentBuilder().parse(example.toFile());
    }

    private static int count(Document document, String localName) {
        return document.getElementsByTagNameNS(DPE, localName).getLength();
    }

    private static String text(Document document, String namespace, String localName) {
        NodeList list = document.getElementsByTagNameNS(namespace, localName);
        assertTrue(list.getLength() > 0, localName);
        return list.item(0).getTextContent();
    }
}
