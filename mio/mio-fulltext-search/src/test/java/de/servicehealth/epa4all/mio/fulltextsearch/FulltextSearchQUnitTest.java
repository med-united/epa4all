package de.servicehealth.epa4all.mio.fulltextsearch;

import de.servicehealth.epa4all.mio.AbstractUi5QUnitTest;
import de.servicehealth.epa4all.mio.Ui5QUnitRunner;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/** QUnit tests of medunited.mio.fulltextsearch (src/test/ui5/medunited/mio/fulltextsearch/test). */
class FulltextSearchQUnitTest extends AbstractUi5QUnitTest {

    @Override
    protected String testPage() {
        return "medunited/mio/fulltextsearch/test/unit.qunit.html";
    }

    /** sap.fhir (FHIRModel) is not part of OpenUI5: it is served from the frontend like in the app. */
    @Override
    protected List<Ui5QUnitRunner.Mount> mounts() {
        List<Ui5QUnitRunner.Mount> mounts = new ArrayList<>(super.mounts());
        mounts.add(new Ui5QUnitRunner.Mount("/sap/fhir/", Path.of("..", "..", "frontend", "webapp", "sap", "fhir")));
        return mounts;
    }
}
