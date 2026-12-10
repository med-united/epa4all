package de.servicehealth.epa4all.xds.registrypackage;

import oasis.names.tc.ebxml_regrep.xsd.rim._3.ClassificationType;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.RegistryPackageType;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DynamicFolderBuilderTest {

    @Test
    void onlyMothersRecordUsesADynamicFolder() {
        assertTrue(DynamicFolderBuilder.isDynamic("pregnancy_childbirth"));
        assertFalse(DynamicFolderBuilder.isDynamic("diga"));
        assertFalse(DynamicFolderBuilder.isDynamic("child"));
        assertFalse(DynamicFolderBuilder.isDynamic(null));
    }

    @Test
    void buildsApprovedFolderWithCodeListAndIdentifiers() {
        RegistryPackageType folder = new DynamicFolderBuilder()
            .withFolderId("urn:uuid:11111111-1111-1111-1111-111111111111")
            .withCode("pregnancy_childbirth", "Schwangerschaft und Geburt")
            .withTitle("Schwangerschaft und Geburt")
            .withPatientId("X110624006^^^&1.2.276.0.76.4.8&ISO")
            .withUniqueId("2.25.1")
            .build();

        assertEquals("urn:oasis:names:tc:ebxml-regrep:StatusType:Approved", folder.getStatus());
        assertTrue(folder.getSlot().isEmpty(), "the ePA rejects Folder.lastUpdateTime from the client");
        assertEquals("Schwangerschaft und Geburt", folder.getName().getLocalizedString().getFirst().getValue());

        ClassificationType node = folder.getClassification().get(0);
        assertEquals("urn:uuid:d9d542f3-6cc4-48b6-8870-ea235fbc94c2", node.getClassificationNode());

        ClassificationType codeList = folder.getClassification().get(1);
        assertEquals("urn:uuid:1ba97051-7806-41a8-a48b-8fce7af683c5", codeList.getClassificationScheme());
        assertEquals("pregnancy_childbirth", codeList.getNodeRepresentation());
        assertEquals("1.2.276.0.76.5.512", codeList.getSlot().getFirst().getValueList().getValue().getFirst());

        assertEquals(2, folder.getExternalIdentifier().size());
        assertEquals("X110624006^^^&1.2.276.0.76.4.8&ISO", folder.getExternalIdentifier().get(0).getValue());
        assertEquals("XDSFolder.uniqueId", folder.getExternalIdentifier().get(1).getName().getLocalizedString().getFirst().getValue());
    }
}
