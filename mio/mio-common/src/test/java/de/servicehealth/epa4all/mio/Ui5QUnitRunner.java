package de.servicehealth.epa4all.mio;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Properties;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * Runs a QUnit page of a MIO library in headless Chrome and returns the results.
 * <p>
 * A local HTTP server serves {@code /resources/**} from the OpenUI5 webjar on the test classpath and every other
 * path from the given folders (the library sources, its tests and those of {@code medunited.mio.common}).
 * The page reports through {@code medunited/mio/common/test/QUnitReporter.js}: when QUnit is done it POSTs the
 * results as JSON to the URL in its {@code report} query parameter.
 */
public final class Ui5QUnitRunner {

    /** Serves the files below {@code dir} under the URL path {@code prefix} (starting and ending with "/"). */
    public record Mount(String prefix, Path dir) {
    }

    private static final String REPORT = "/__qunit_report";
    private static final Map<String, String> TYPES = Map.ofEntries(
        Map.entry("html", "text/html; charset=UTF-8"),
        Map.entry("js", "application/javascript; charset=UTF-8"),
        Map.entry("json", "application/json; charset=UTF-8"),
        Map.entry("xml", "application/xml; charset=UTF-8"),
        Map.entry("css", "text/css; charset=UTF-8"),
        Map.entry("properties", "text/plain; charset=UTF-8"),
        Map.entry("map", "application/json; charset=UTF-8"),
        Map.entry("svg", "image/svg+xml"),
        Map.entry("png", "image/png"),
        Map.entry("woff2", "font/woff2"),
        Map.entry("woff", "font/woff"),
        Map.entry("ttf", "font/ttf")
    );

    private Ui5QUnitRunner() {
    }

    /** @return the Chrome/Chromium binary: system property {@code chrome.bin}, env {@code CHROME_BIN} or the PATH */
    public static Optional<Path> findChrome() {
        List<String> candidates = new ArrayList<>();
        Optional.ofNullable(System.getProperty("chrome.bin")).ifPresent(candidates::add);
        Optional.ofNullable(System.getenv("CHROME_BIN")).ifPresent(candidates::add);
        for (String dir : System.getenv().getOrDefault("PATH", "").split(File.pathSeparator)) {
            for (String name : List.of("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome")) {
                candidates.add(dir + File.separator + name);
            }
        }
        candidates.add("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
        return candidates.stream().map(Path::of).filter(Files::isExecutable).findFirst();
    }

    /**
     * @param chrome  browser binary
     * @param page    page path below the server root, e.g. {@code medunited/mio/common/test/unit.qunit.html}
     * @param mounts  folders to serve, the first one that holds a file wins
     * @param timeout maximum time until the page reports
     * @return the report: {@code { total, failed, tests: [{ module, name, failed, passed, assertions: [...] }], error }}
     */
    public static JsonNode run(Path chrome, String page, List<Mount> mounts, Duration timeout) throws Exception {
        String webjar = "META-INF/resources/webjars/openui5/" + openui5Version();
        CompletableFuture<String> report = new CompletableFuture<>();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            try (exchange) {
                String path = exchange.getRequestURI().getPath();
                if (REPORT.equals(path)) {
                    report.complete(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                    send(exchange, 204, "text/plain", new byte[0]);
                } else if (path.startsWith("/resources/")) {
                    try (InputStream in = Ui5QUnitRunner.class.getClassLoader().getResourceAsStream(webjar + path)) {
                        if (in == null) {
                            send(exchange, 404, "text/plain", new byte[0]);
                        } else {
                            send(exchange, 200, type(path), in.readAllBytes());
                        }
                    }
                } else {
                    Optional<Path> file = resolve(mounts, path);
                    if (file.isPresent()) {
                        send(exchange, 200, type(path), Files.readAllBytes(file.get()));
                    } else {
                        send(exchange, 404, "text/plain", new byte[0]);
                    }
                }
            }
        });
        server.start();
        Path profile = Files.createTempDirectory("mio-qunit-chrome");
        Process browser = null;
        try {
            String url = "http://127.0.0.1:" + server.getAddress().getPort() + "/" + page + "?report=" + REPORT;
            browser = new ProcessBuilder(chrome.toString(), "--headless=new", "--no-sandbox", "--disable-gpu",
                "--disable-dev-shm-usage", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
                "--window-size=1440,1000", "--user-data-dir=" + profile, url)
                .redirectErrorStream(true)
                .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                .start();
            String json;
            try {
                json = report.get(timeout.toMillis(), TimeUnit.MILLISECONDS);
            } catch (TimeoutException e) {
                throw new AssertionError("QUnit page " + page + " did not report within " + timeout
                    + " (open it in a browser to see why)");
            }
            return new ObjectMapper().readTree(json);
        } finally {
            if (browser != null) {
                // Chrome's helper processes keep writing into the profile: stop them as well
                List<ProcessHandle> helpers = browser.descendants().toList();
                browser.destroy();
                if (!browser.waitFor(5, TimeUnit.SECONDS)) {
                    browser.destroyForcibly();
                }
                helpers.forEach(ProcessHandle::destroyForcibly);
                for (ProcessHandle helper : helpers) {
                    helper.onExit().completeOnTimeout(helper, 5, TimeUnit.SECONDS).join();
                }
            }
            server.stop(0);
            deleteQuietly(profile);
        }
    }

    private static Optional<Path> resolve(List<Mount> mounts, String path) {
        for (Mount mount : mounts) {
            if (path.startsWith(mount.prefix())) {
                Path dir = mount.dir().toAbsolutePath().normalize();
                Path file = dir.resolve(path.substring(mount.prefix().length())).normalize();
                if (file.startsWith(dir) && Files.isRegularFile(file)) {
                    return Optional.of(file);
                }
            }
        }
        return Optional.empty();
    }

    private static String openui5Version() throws IOException {
        try (InputStream in = Ui5QUnitRunner.class.getClassLoader()
            .getResourceAsStream("META-INF/maven/org.webjars/openui5/pom.properties")) {
            if (in == null) {
                throw new IllegalStateException("org.webjars:openui5 is not on the test classpath");
            }
            Properties properties = new Properties();
            properties.load(in);
            return properties.getProperty("version");
        }
    }

    private static String type(String path) {
        String extension = path.substring(path.lastIndexOf('.') + 1);
        return TYPES.getOrDefault(extension, "application/octet-stream");
    }

    private static void send(HttpExchange exchange, int status, String type, byte[] body) throws IOException {
        exchange.getResponseHeaders().set("Content-Type", type);
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, body.length == 0 ? -1 : body.length);
        if (body.length > 0) {
            exchange.getResponseBody().write(body);
        }
    }

    /** Deletes the temporary browser profile; files Chrome removes meanwhile are no error (retried once). */
    private static void deleteQuietly(Path dir) {
        for (int attempt = 0; attempt < 2 && Files.exists(dir); attempt++) {
            try (var files = Files.walk(dir)) {
                files.sorted((a, b) -> b.compareTo(a)).forEach(p -> p.toFile().delete());
            } catch (IOException | java.io.UncheckedIOException ignored) {
                // a file vanished during the walk: try again
            }
        }
    }

    /** @return a readable description of the failed assertions of one QUnit test */
    static String describe(JsonNode test) {
        StringBuilder message = new StringBuilder();
        for (JsonNode assertion : test.path("assertions")) {
            message.append(assertion.path("message").asText("assertion failed"));
            if (assertion.hasNonNull("expected") || assertion.hasNonNull("actual")) {
                message.append(" (expected: ").append(assertion.path("expected").asText())
                    .append(", actual: ").append(assertion.path("actual").asText()).append(')');
            }
            if (!assertion.path("source").asText().isBlank()) {
                message.append('\n').append(assertion.path("source").asText());
            }
            message.append('\n');
        }
        return message.toString();
    }

    /** {@code -Dmio.qunit.timeout=<seconds>}, default 120 */
    static Duration timeout() {
        return Duration.ofSeconds(Long.getLong("mio.qunit.timeout", 120));
    }

    /** {@code -Dmio.qunit.required=true}: fail instead of skipping when no Chrome is installed (CI) */
    static boolean required() {
        return Boolean.getBoolean("mio.qunit.required");
    }
}
