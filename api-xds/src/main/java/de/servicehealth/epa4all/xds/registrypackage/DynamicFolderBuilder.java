package de.servicehealth.epa4all.xds.registrypackage;

import oasis.names.tc.ebxml_regrep.xsd.rim._3.ClassificationType;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.ExternalIdentifierType;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.InternationalStringType;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.RegistryPackageType;

import java.util.Set;

import static de.servicehealth.epa4all.xds.XDSUtils.createLocalizedString;
import static de.servicehealth.epa4all.xds.XDSUtils.createSlotType;
import static de.servicehealth.epa4all.xds.XDSUtils.generateUrnUuid;
import static de.servicehealth.epa4all.xds.classification.ClassificationBuilder.CLASSIFICATION_OBJECT_TYPE;
import static de.servicehealth.epa4all.xds.externalidentifier.ExternalIdentifierBuilder.EXTERNAL_IDENTIFIER_OBJECT_TYPE;

/**
 * Builds an XDS Folder for the dynamic ePA folder of the Mutterpass (pregnancy_childbirth).
 * DiGA folders cannot be created by a primary system (ePA: "Creating static or DiGA folders is not allowed").
 * The ePA does not categorize these documents automatically; the client has to create the folder
 * and associate the document with it in the same submission (gemILF_PS_ePA, gemSpec_Aktensystem_ePAfueralle).
 */
public class DynamicFolderBuilder {

    public static final Set<String> DYNAMIC_FOLDER_CODES = Set.of("pregnancy_childbirth");
    public static final String FOLDER_CODE_SYSTEM = "1.2.276.0.76.5.512";

    private static final String APPROVED = "urn:oasis:names:tc:ebxml-regrep:StatusType:Approved";
    private static final String REGISTRY_PACKAGE_OBJECT_TYPE = "urn:oasis:names:tc:ebxml-regrep:ObjectType:RegistryObject:RegistryPackage";
    private static final String FOLDER_CLASSIFICATION_NODE = "urn:uuid:d9d542f3-6cc4-48b6-8870-ea235fbc94c2";
    private static final String FOLDER_CODE_LIST_SCHEME = "urn:uuid:1ba97051-7806-41a8-a48b-8fce7af683c5";
    private static final String FOLDER_PATIENT_ID_SCHEME = "urn:uuid:f64ffdf0-4b97-4e06-b79f-a52b38ec2f8a";
    private static final String FOLDER_UNIQUE_ID_SCHEME = "urn:uuid:75df8f67-9973-4fbe-a900-df66cefecc5a";

    private String folderId;
    private String code;
    private String displayName;
    private String title;
    private String patientId;
    private String uniqueId;

    public static boolean isDynamic(String folderCode) {
        return folderCode != null && DYNAMIC_FOLDER_CODES.contains(folderCode);
    }

    public DynamicFolderBuilder withFolderId(String folderId) {
        this.folderId = folderId;
        return this;
    }

    public DynamicFolderBuilder withCode(String code, String displayName) {
        this.code = code;
        this.displayName = displayName;
        return this;
    }

    public DynamicFolderBuilder withTitle(String title) {
        this.title = title;
        return this;
    }

    public DynamicFolderBuilder withPatientId(String patientId) {
        this.patientId = patientId;
        return this;
    }

    public DynamicFolderBuilder withUniqueId(String uniqueId) {
        this.uniqueId = uniqueId;
        return this;
    }

    public RegistryPackageType build() {
        RegistryPackageType folder = new RegistryPackageType();
        folder.setObjectType(REGISTRY_PACKAGE_OBJECT_TYPE);
        folder.setId(folderId);
        folder.setStatus(APPROVED);
        folder.setName(internationalString(title));

        ClassificationType folderNode = new ClassificationType();
        folderNode.setId(generateUrnUuid());
        folderNode.setClassifiedObject(folderId);
        folderNode.setClassificationNode(FOLDER_CLASSIFICATION_NODE);
        folderNode.setObjectType(CLASSIFICATION_OBJECT_TYPE);
        folder.getClassification().add(folderNode);

        ClassificationType codeList = new ClassificationType();
        codeList.setId(generateUrnUuid());
        codeList.setClassifiedObject(folderId);
        codeList.setClassificationScheme(FOLDER_CODE_LIST_SCHEME);
        codeList.setNodeRepresentation(code);
        codeList.setObjectType(CLASSIFICATION_OBJECT_TYPE);
        codeList.getSlot().add(createSlotType("codingScheme", FOLDER_CODE_SYSTEM));
        codeList.setName(internationalString(displayName));
        folder.getClassification().add(codeList);

        folder.getExternalIdentifier().add(externalIdentifier(FOLDER_PATIENT_ID_SCHEME, patientId, "XDSFolder.patientId"));
        folder.getExternalIdentifier().add(externalIdentifier(FOLDER_UNIQUE_ID_SCHEME, uniqueId, "XDSFolder.uniqueId"));
        return folder;
    }

    private ExternalIdentifierType externalIdentifier(String scheme, String value, String name) {
        ExternalIdentifierType identifier = new ExternalIdentifierType();
        identifier.setId(generateUrnUuid());
        identifier.setObjectType(EXTERNAL_IDENTIFIER_OBJECT_TYPE);
        identifier.setRegistryObject(folderId);
        identifier.setIdentificationScheme(scheme);
        identifier.setValue(value);
        identifier.setName(internationalString(name));
        return identifier;
    }

    private static InternationalStringType internationalString(String value) {
        InternationalStringType name = new InternationalStringType();
        name.getLocalizedString().add(createLocalizedString(null, value));
        return name;
    }
}
