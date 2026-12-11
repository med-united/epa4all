package de.servicehealth.epa4all.integration.base;

import de.servicehealth.epa4all.server.filetracker.FolderService;
import de.servicehealth.epa4all.server.jmx.TelematikMXBeanRegistry;
import de.servicehealth.folder.WebdavConfig;
import io.quarkus.test.junit.QuarkusMock;
import jakarta.inject.Inject;

import java.io.File;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@SuppressWarnings("UnusedReturnValue")
public class AbstractWebdavIT {


    @Inject
    TelematikMXBeanRegistry telematikMXBeanRegistry;


    protected WebdavConfig mockWebdavConfig(File tempDir, Duration additionalRetainPeriod) {
        WebdavConfig webdavConfig = mock(WebdavConfig.class);

        File webdav = new File(tempDir, "webdav");
        webdav.mkdirs();
        when(webdavConfig.getRootFolder()).thenReturn(webdav.getAbsolutePath());
        when(webdavConfig.getDefaultLimit()).thenReturn(20);

        Duration duration = additionalRetainPeriod != null ? additionalRetainPeriod : Duration.ofDays(0);
        when(webdavConfig.getAdditionalRetainPeriod()).thenReturn(duration);
        when(webdavConfig.getAvailableProps(eq(true))).thenReturn(Map.of(
            "Mandatory", Arrays.asList("creationdate,getlastmodified,displayname,resourcetype".split(",")),
            "Root", Arrays.asList("".split("root")),
            "Telematik", Arrays.asList("smcb".split(",")),
            "Insurant", Arrays.asList("firstname,lastname,birthday".split(",")),
            "Category", Arrays.asList("firstname,lastname,birthday,entryuuid".split(","))
        ));
        when(webdavConfig.getAvailableProps(eq(false))).thenReturn(Map.of(
            "Mandatory", Arrays.asList("creationdate,getlastmodified,displayname".split(",")),
            "Checksum", Arrays.asList("entries".split(",")),
            "Entitlement", Arrays.asList("firstname,lastname,birthday,validto".split(",")),
            "Other", Arrays.asList("firstname,lastname,birthday,getcontenttype,getcontentlength".split(","))
        ));
        when(webdavConfig.getSmcbFolders()).thenReturn(
            Map.of(
                "eab", "2ed345b1-35a3-49e1-a4af-d71ca4f23e57",
                "other", "605a9f3c-bfe8-4830-a3e3-25a4ec6612cb",
                "local", "00000000-0000-0000-0000-000000000000"
            )
        );

        FolderService folderService = new FolderService(webdavConfig, telematikMXBeanRegistry);

        QuarkusMock.installMockForType(folderService, FolderService.class);
        QuarkusMock.installMockForType(webdavConfig, WebdavConfig.class);
        return webdavConfig;
    }
}
