package de.servicehealth.epa4all.integration.bc.wiremock;

import de.servicehealth.epa4all.common.profile.WireMockProfile;
import de.servicehealth.epa4all.integration.base.AbstractWiremockTest;
import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublisher;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.zip.GZIPOutputStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Uses java.net.http, because it sends dot segments as they are.
 */
@QuarkusTest
@TestProfile(WireMockProfile.class)
public class WebdavPathIT extends AbstractWiremockTest {

    private static final String CONTENT = "outside of the webdav folder";

    @TestHTTPResource("/")
    URI baseUri;

    private final HttpClient client = HttpClient.newHttpClient();

    private Path webdav;
    private Path outside;

    @BeforeEach
    public void createFiles() throws Exception {
        webdav = tempDir.resolve("webdav");
        Files.createDirectories(webdav.resolve("folder"));
        Files.writeString(webdav.resolve("folder/inside.txt"), "inside");
        outside = tempDir.resolve("outside.txt");
        Files.writeString(outside, CONTENT);
    }

    @Test
    public void filesWithinTheFolderAreServed() throws Exception {
        HttpResponse<String> response = call("GET", "webdav/folder/inside.txt");
        assertEquals(200, response.statusCode());
        assertEquals("inside", response.body());

        assertEquals(200, call("GET", "webdav/folder/%2e%2e/folder/inside.txt").statusCode());
        assertEquals(404, call("GET", "webdav/missing.txt").statusCode());

        assertEquals(201, call("PUT", "webdav/folder/new.txt", gzip("new")).statusCode());
        assertEquals("new", Files.readString(webdav.resolve("folder/new.txt")));
        assertEquals(204, call("DELETE", "webdav/folder/new.txt").statusCode());
        assertFalse(Files.exists(webdav.resolve("folder/new.txt")));
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "webdav/../outside.txt",
        "webdav/%2e%2e/outside.txt",
        "webdav/..%2foutside.txt",
        "webdav/folder/%2e%2e/%2e%2e/outside.txt",
        "webdav/folder/..%2f..%2foutside.txt"
    })
    public void filesOutsideOfTheFolderAreNotAccessible(String path) throws Exception {
        for (String method : new String[]{"GET", "PROPFIND", "DELETE"}) {
            HttpResponse<String> response = call(method, path);
            assertTrue(response.statusCode() >= 400, method + " " + response.statusCode());
            assertFalse(response.body().contains(CONTENT));
        }
        assertTrue(call("PUT", path, gzip("changed")).statusCode() >= 400);
        assertEquals(CONTENT, Files.readString(outside));
    }

    @Test
    public void nothingIsCreatedOutsideOfTheFolder() throws Exception {
        assertEquals(403, call("PUT", "webdav/%2e%2e/new.txt", gzip("new")).statusCode());
        assertFalse(Files.exists(tempDir.resolve("new.txt")));

        assertEquals(403, call("MKCOL", "webdav/%2e%2e/new").statusCode());
        assertFalse(Files.exists(tempDir.resolve("new")));
    }

    @Test
    public void folderWithTheSamePrefixIsOutside() throws Exception {
        Path sibling = Files.createDirectories(tempDir.resolve("webdav-other"));
        Files.writeString(sibling.resolve("file.txt"), CONTENT);
        assertEquals(403, call("GET", "webdav/%2e%2e/webdav-other/file.txt").statusCode());
    }

    @ParameterizedTest
    @ValueSource(strings = {"webdav/folder", "webdav/folder/inside.txt"})
    public void nothingIsMovedOutOfTheFolder(String source) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(baseUri.resolve("/" + source))
            .header("Destination", "../moved")
            .header("Overwrite", "T")
            .method("MOVE", BodyPublishers.noBody())
            .build();
        assertEquals(403, client.send(request, HttpResponse.BodyHandlers.ofString()).statusCode());
        assertFalse(Files.exists(tempDir.resolve("moved")));
        assertTrue(Files.exists(webdav.resolve("folder/inside.txt")));
    }

    private HttpResponse<String> call(String method, String path) throws Exception {
        return call(method, path, BodyPublishers.noBody());
    }

    private HttpResponse<String> call(String method, String path, BodyPublisher body) throws Exception {
        // not resolve(), which removes the dot segments
        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUri + path))
            .header("Content-Type", method.equals("PUT") ? "application/octet-stream" : "application/xml")
            .method(method, body)
            .build();
        return client.send(request, HttpResponse.BodyHandlers.ofString());
    }

    private static BodyPublisher gzip(String content) throws Exception {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (GZIPOutputStream gzip = new GZIPOutputStream(bytes)) {
            gzip.write(content.getBytes());
        }
        return BodyPublishers.ofByteArray(bytes.toByteArray());
    }
}
