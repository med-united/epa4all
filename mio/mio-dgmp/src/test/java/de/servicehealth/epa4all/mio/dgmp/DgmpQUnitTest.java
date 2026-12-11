package de.servicehealth.epa4all.mio.dgmp;

import de.servicehealth.epa4all.mio.AbstractUi5QUnitTest;
import de.servicehealth.epa4all.mio.Ui5QUnitRunner;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * QUnit tests of medunited.mio.dgmp (src/test/ui5/medunited/mio/dgmp/test). The library reads and writes with
 * sap.fhir.model.r4.FHIRModel, which is not part of OpenUI5: it is served from the frontend (frontend/webapp/sap/fhir).
 */
class DgmpQUnitTest extends AbstractUi5QUnitTest {

    @Override
    protected String testPage() {
        return "medunited/mio/dgmp/test/unit.qunit.html";
    }

    @Override
    protected List<Ui5QUnitRunner.Mount> mounts() {
        List<Ui5QUnitRunner.Mount> mounts = new ArrayList<>(super.mounts());
        mounts.add(new Ui5QUnitRunner.Mount("/sap/fhir/", Path.of("..", "..", "frontend", "webapp", "sap", "fhir")));
        return mounts;
    }
}
