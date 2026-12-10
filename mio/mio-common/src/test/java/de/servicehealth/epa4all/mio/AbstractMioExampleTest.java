package de.servicehealth.epa4all.mio;

import ca.uhn.fhir.context.FhirContext;
import ca.uhn.fhir.parser.IParser;
import ca.uhn.fhir.parser.StrictErrorHandler;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.hl7.fhir.r4.model.Bundle;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.w3c.dom.Document;

import javax.xml.parsers.DocumentBuilderFactory;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URISyntaxException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Checks every example document of a MIO module (classpath folder {@code mio/<id>/examples/}):
 * <ul>
 *     <li>well-formed XML,</li>
 *     <li>for FHIR modules: parsable by HAPI with the strict error handler and carrying the expected Bundle profile,</li>
 *     <li>the upload Content-Type of the module is one of the MIME types the IG {@code ig-<ig>.json} allows,
 *     so {@code POST /xds-document/upload?ig=<ig>} produces metadata the ePA accepts.</li>
 * </ul>
 * Module tests extend this class and add checks for the content their UI shows.
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public abstract class AbstractMioExampleTest {

    protected static final FhirContext FHIR = FhirContext.forR4Cached();

    /** Module id, e.g. {@code vaccination}; examples are read from {@code mio/<id>/examples/}. */
    protected abstract String mioId();

    /** IG names (value of the {@code ig} query parameter) the examples are uploaded with. */
    protected abstract List<String> igNames();

    /** Content-Type the frontend sends when uploading a document of this module. */
    protected abstract String uploadContentType();

    /** Canonical URL prefix of the Bundle profile for FHIR modules, {@code null} for non-FHIR documents. */
    protected abstract String bundleProfilePrefix();

    protected List<Path> examples() throws IOException, URISyntaxException {
        URL folder = getClass().getClassLoader().getResource("mio/" + mioId() + "/examples");
        assertNotNull(folder, "No examples folder mio/" + mioId() + "/examples on the classpath");
        try (Stream<Path> files = Files.list(Path.of(folder.toURI()))) {
            return files.filter(Files::isRegularFile).sorted().toList();
        }
    }

    protected Stream<Path> exampleSource() throws IOException, URISyntaxException {
        return examples().stream();
    }

    protected Bundle parseBundle(Path example) throws IOException {
        IParser parser = FHIR.newXmlParser().setParserErrorHandler(new StrictErrorHandler());
        return parser.parseResource(Bundle.class, Files.readString(example, StandardCharsets.UTF_8));
    }

    @Test
    void moduleHasAtLeastTwoExamples() throws Exception {
        assertTrue(examples().size() >= 2, "Every MIO module needs at least a full and a minimal example");
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void exampleIsWellFormedXml(Path example) throws Exception {
        if (!example.toString().endsWith(".xml")) {
            return;
        }
        DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
        factory.setNamespaceAware(true);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        Document document = factory.newDocumentBuilder().parse(new ByteArrayInputStream(Files.readAllBytes(example)));
        assertNotNull(document.getDocumentElement());
    }

    @ParameterizedTest
    @MethodSource("exampleSource")
    void fhirExampleParsesStrictAndHasBundleProfile(Path example) throws Exception {
        if (bundleProfilePrefix() == null) {
            return;
        }
        Bundle bundle = parseBundle(example);
        assertTrue(
            bundle.getMeta().getProfile().stream().anyMatch(p -> p.getValue().startsWith(bundleProfilePrefix())),
            example.getFileName() + " has no profile starting with " + bundleProfilePrefix()
        );
        assertEquals(Bundle.BundleType.DOCUMENT, bundle.getType(), example.getFileName() + " must be a document bundle");
        assertFalse(bundle.getEntry().isEmpty());
    }

    @Test
    void uploadContentTypeIsAllowedByIg() throws Exception {
        for (String ig : igNames()) {
            List<String> mimeTypes = igMimeTypes(ig);
            assertFalse(mimeTypes.isEmpty(), "IG " + ig + " defines no documentEntry.mimeType");
            assertTrue(mimeTypes.contains(uploadContentType()),
                "IG " + ig + " allows " + mimeTypes + " but the module uploads " + uploadContentType());
        }
    }

    /** Reads documentEntry.mimeType of all elements of {@code ig-schema/ig-<ig>.json} shipped by api-xds. */
    protected static List<String> igMimeTypes(String ig) throws IOException {
        String resource = "ig-schema/ig-" + ig + ".json";
        try (InputStream is = AbstractMioExampleTest.class.getClassLoader().getResourceAsStream(resource)) {
            assertNotNull(is, "IG schema " + resource + " not found in api-xds");
            JsonNode root = new ObjectMapper().readTree(is);
            List<String> mimeTypes = new ArrayList<>();
            for (JsonNode element : root.path("elements")) {
                for (JsonNode metadata : element.path("metadata")) {
                    if ("documentEntry.mimeType".equals(metadata.path("name").asText())) {
                        metadata.path("value").forEach(v -> mimeTypes.add(v.asText()));
                    }
                }
            }
            return mimeTypes;
        }
    }
}
