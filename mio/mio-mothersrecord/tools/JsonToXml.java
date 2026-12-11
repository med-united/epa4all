import ca.uhn.fhir.context.FhirContext;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.hl7.fhir.r4.model.Bundle;
import org.hl7.fhir.r4.model.IdType;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Converts a FHIR JSON Bundle (output of tools/prepare_examples.py) to FHIR XML in canonical element order and
 * puts the origin as an XML comment at the top. Single-file program, run with HAPI FHIR on the class path
 * (e.g. the test class path of this module):
 *
 *   java -cp "$(cat cp.txt)" tools/JsonToXml.java in.json out.xml "origin text"
 */
public class JsonToXml {

    public static void main(String[] args) throws Exception {
        FhirContext fhir = FhirContext.forR4();
        String json = Files.readString(Path.of(args[0]), StandardCharsets.UTF_8);
        Bundle bundle = fhir.newJsonParser().parseResource(Bundle.class, json);
        // HAPI replaces the id of entry resources by the fullUrl (urn:uuid:...) and then omits <id>: restore it
        JsonNode entries = new ObjectMapper().readTree(json).path("entry");
        for (int i = 0; i < entries.size(); i++) {
            JsonNode resource = entries.get(i).path("resource");
            if (resource.hasNonNull("id")) {
                bundle.getEntry().get(i).getResource().setIdElement(new IdType(resource.get("resourceType").asText(), resource.get("id").asText()));
            }
        }
        String xml = fhir.newXmlParser().setPrettyPrint(true).encodeResourceToString(bundle)
            .replaceAll("(<resource>\\s*<\\w+) xmlns=\"http://hl7.org/fhir\"", "$1"); // namespace only on the root
        String comment = "<!--\n  " + args[2].replace("--", "-").replace("\n", "\n  ") + "\n-->\n";
        Files.writeString(Path.of(args[1]), "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" + comment + xml + "\n", StandardCharsets.UTF_8);
    }
}
