package de.servicehealth.epa4all.mio;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

/**
 * Runs the QUnit page of a MIO library ({@code src/test/ui5/medunited/mio/<name>/test/unit.qunit.html}) in
 * headless Chrome during {@code mvn test}; every QUnit test becomes one JUnit test.
 * <p>
 * Served are the library ({@code src/main/ui5}), its tests ({@code src/test/ui5}), its examples
 * ({@code src/main/resources/mio/<name>/examples} under {@code /medunited/mio/<name>/examples/}) and the same
 * folders of {@code mio-common}; OpenUI5 comes from the {@code org.webjars:openui5} test dependency.
 * Without Chrome the tests are skipped, with {@code -Dmio.qunit.required=true} they fail.
 */
public abstract class AbstractUi5QUnitTest {

    /** @return page below the server root, e.g. {@code medunited/mio/vaccination/test/unit.qunit.html} */
    protected abstract String testPage();

    /** Folders served to the page; the module's own folders come before those of mio-common. */
    protected List<Ui5QUnitRunner.Mount> mounts() {
        Path common = Path.of("..", "mio-common");
        List<Ui5QUnitRunner.Mount> mounts = new ArrayList<>();
        for (Path module : List.of(Path.of(""), common)) {
            mounts.add(new Ui5QUnitRunner.Mount("/medunited/", module.resolve("src/test/ui5/medunited")));
            mounts.add(new Ui5QUnitRunner.Mount("/medunited/", module.resolve("src/main/ui5/medunited")));
            mounts.add(new Ui5QUnitRunner.Mount("/medunited/mio/", module.resolve("src/main/resources/mio")));
        }
        return mounts;
    }

    @TestFactory
    Stream<DynamicTest> qunit() throws Exception {
        Optional<Path> chrome = Ui5QUnitRunner.findChrome();
        if (chrome.isEmpty()) {
            String message = "No Chrome/Chromium found (set -Dchrome.bin or CHROME_BIN): QUnit tests of "
                + testPage() + " skipped";
            if (Ui5QUnitRunner.required()) {
                fail(message);
            }
            Assumptions.abort(message);
        }
        JsonNode report = Ui5QUnitRunner.run(chrome.get(), testPage(), mounts(), Ui5QUnitRunner.timeout());
        if (report.hasNonNull("error")) {
            fail("QUnit page " + testPage() + " failed to run: " + report.get("error").asText());
        }
        List<DynamicTest> tests = new ArrayList<>();
        report.path("tests").forEach(test -> tests.add(DynamicTest.dynamicTest(
            test.path("module").asText() + " › " + test.path("name").asText(),
            () -> {
                if (test.path("failed").asInt() > 0) {
                    fail(Ui5QUnitRunner.describe(test));
                }
            })));
        assertTrue(!tests.isEmpty(), "QUnit page " + testPage() + " ran no tests");
        return tests.stream();
    }
}
