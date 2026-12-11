package de.servicehealth.epa4all.xds;

import de.servicehealth.epa4all.xds.association.AssociationType;
import de.servicehealth.epa4all.xds.association.SSDEAssociationBuilder;
import de.servicehealth.epa4all.xds.author.AuthorPerson;
import de.servicehealth.epa4all.xds.ebrim.FolderDefinition;
import de.servicehealth.epa4all.xds.externalidentifier.de.DEPatientIdExternalIdentifierBuilder;
import de.servicehealth.epa4all.xds.externalidentifier.de.DEUniqueIdExternalIdentifierBuilder;
import de.servicehealth.epa4all.xds.externalidentifier.ss.SSPatientIdExternalIdentifierBuilder;
import de.servicehealth.epa4all.xds.externalidentifier.ss.SSUniqueIdExternalIdentifierBuilder;
import de.servicehealth.epa4all.xds.extrinsic.StableDocumentEntryBuilder;
import de.servicehealth.epa4all.xds.registrypackage.DynamicFolderBuilder;
import de.servicehealth.epa4all.xds.registryobjectlist.RegistryObjectListTypeBuilder;
import de.servicehealth.epa4all.xds.registrypackage.RegistryPackageBuilder;
import ihe.iti.xds_b._2007.ProvideAndRegisterDocumentSetRequestType;
import jakarta.enterprise.context.Dependent;
import jakarta.inject.Inject;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.AssociationType1;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.ExtrinsicObjectType;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.RegistryObjectListType;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.RegistryPackageType;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static de.servicehealth.epa4all.xds.XDSUtils.generateOID;
import static de.servicehealth.epa4all.xds.XDSUtils.generateUrnUuid;
import static de.servicehealth.epa4all.xds.XDSUtils.isPdfCompliant;
import static de.servicehealth.epa4all.xds.XDSUtils.isXmlCompliant;

@Dependent
public class ProvideAndRegisterSingleDocumentTypeBuilder extends ProvideAndRegisterDocumentBuilder {

    @Inject
    RegistryPackageBuilder registryPackageBuilder;

    @Inject
    StableDocumentEntryBuilder stableDocumentEntryBuilder;

    @Inject
    SSDEAssociationBuilder ssdeAssociationBuilder;

    private ProvideAndRegisterDocumentSetRequestType.Document document;
    private List<FolderDefinition> folderDefinitions;
    private AuthorPerson authorPerson;
    private String authorInstitution;
    private String telematikId;
    private String documentId;
    private String fileName;
    private String title;
    private String praxis;
    private String practiceSetting;
    private String information;
    private String information2;
    private List<CustomCodingScheme> customCodingSchemes;
    private String contentType;
    private String languageCode;
    private String kvnr;
    private String dynamicFolderCode;
    private String dynamicFolderDisplayName;
    private String existingDynamicFolderId;

    /**
     * Mutterpass documents have to be submitted together with a dynamic XDS folder,
     * the ePA does not assign them to a category on its own.
     */
    public ProvideAndRegisterSingleDocumentTypeBuilder withDynamicFolder(String code, String displayName) {
        return withDynamicFolder(code, displayName, null);
    }

    /**
     * @param existingFolderId entryUUID of an approved folder with this code in the record (FindFolders), or null.
     *                         The ePA rejects a second folder with the same title (XDSDuplicateFolder), so the
     *                         document is added to the existing folder instead of creating a new one.
     */
    public ProvideAndRegisterSingleDocumentTypeBuilder withDynamicFolder(String code, String displayName, String existingFolderId) {
        this.dynamicFolderCode = code;
        this.dynamicFolderDisplayName = displayName;
        this.existingDynamicFolderId = existingFolderId;
        return this;
    }

    public void init(
        ProvideAndRegisterDocumentSetRequestType.Document document,
        List<FolderDefinition> folderDefinitions,
        AuthorPerson authorPerson,
        String authorInstitution,
        String telematikId,
        String documentId,
        String fileName,
        String title,
        String praxis,
        String practiceSetting,
        String information,
        String information2,
        List<CustomCodingScheme> customCodingSchemes,
        String contentType,
        String languageCode,
        String kvnr
    ) {
        this.document = document;
        this.documentId = documentId;
        this.telematikId = telematikId;
        this.title = title;
        this.praxis = praxis;
        this.practiceSetting = practiceSetting;
        this.information = information;
        this.information2 = information2;
        this.customCodingSchemes = customCodingSchemes;
        this.fileName = fileName;
        this.contentType = contentType;
        this.languageCode = languageCode;
        this.authorPerson = authorPerson;
        this.authorInstitution = authorInstitution;
        this.kvnr = kvnr;
        this.folderDefinitions = new ArrayList<>(folderDefinitions);
        this.dynamicFolderCode = null;
        this.dynamicFolderDisplayName = null;
        this.existingDynamicFolderId = null;
    }

    @Override
    public ProvideAndRegisterDocumentSetRequestType build() {
        withDocument(document);

        String submissionSetId = generateUrnUuid();
        String associationId = generateUrnUuid();

        String ssPatientId = UUID.randomUUID().toString();
        String ssUniqueId = UUID.randomUUID().toString();
        String dePatientId = UUID.randomUUID().toString();
        String deUniqueId = UUID.randomUUID().toString(); // TODO perhaps we could store id for further document lookup

        String uniqueIdValue = generateOID();
        String submissionSetUniqueIdValue = generateOID();

        String patientExternalIdValue = kvnr + "^^^&1.2.276.0.76.4.8&ISO";
        RegistryPackageType registryPackageType = registryPackageBuilder
            .withTelematikId(telematikId)
            .withSubmissionSetId(submissionSetId)
            .withAuthorPerson(authorPerson)
            .withAuthorInstitution(authorInstitution)
            .withExternalIdentifiers(
                new SSPatientIdExternalIdentifierBuilder(ssPatientId).withRegistryObject(submissionSetId).withValue(patientExternalIdValue).build(),
                new SSUniqueIdExternalIdentifierBuilder(ssUniqueId).withValue(submissionSetUniqueIdValue).withRegistryObject(submissionSetId).build()
            )
            .build();

        String value;
        if (isXmlCompliant(contentType)) {
            value = uniqueIdValue + ".xml";
        } else if (isPdfCompliant(contentType)) {
            value = uniqueIdValue + ".pdf";
        } else {
            value = uniqueIdValue;
        }

        ExtrinsicObjectType extrinsicObjectType = stableDocumentEntryBuilder
            .withDocumentId(documentId)
            .withLanguageCode(languageCode)
            .withMimeType(contentType)
            .withUniqueId(value)
            .withValue(title == null ? fileName : title)
            .withExternalIdentifiers(
                new DEPatientIdExternalIdentifierBuilder(dePatientId).withRegistryObject(documentId).withValue(patientExternalIdValue).build(),
                new DEUniqueIdExternalIdentifierBuilder(deUniqueId).withValue(uniqueIdValue).withRegistryObject(documentId).build()
            )
            // calls withClassifications() internally
            .finalize(
                contentType,
                authorPerson,
                telematikId,
                authorInstitution,
                praxis,
                practiceSetting,
                information,
                information2,
                customCodingSchemes,
                folderDefinitions
            ).build();

        AssociationType1 associationType1 = ssdeAssociationBuilder
            .withAssociationId(associationId)
            .newDocument(true)
            .withSourceObject(submissionSetId)
            .withTargetObject(documentId)
            .withAssociationType(AssociationType.Membership)
            .build();

        RegistryObjectListTypeBuilder registryObjectListTypeBuilder = new RegistryObjectListTypeBuilder()
            .withRegistryPackageType(registryPackageType)
            .withExtrinsicObjectType(extrinsicObjectType)
            .withAssociationType1(associationType1);

        if (DynamicFolderBuilder.isDynamic(dynamicFolderCode) && existingDynamicFolderId != null) {
            String folderDocumentAssociationId = generateUrnUuid();
            registryObjectListTypeBuilder.withAssociations(
                membership(folderDocumentAssociationId, existingDynamicFolderId, documentId),
                membership(generateUrnUuid(), submissionSetId, folderDocumentAssociationId)
            );
        } else if (DynamicFolderBuilder.isDynamic(dynamicFolderCode)) {
            String folderId = generateUrnUuid();
            String folderDocumentAssociationId = generateUrnUuid();
            RegistryPackageType folder = new DynamicFolderBuilder()
                .withFolderId(folderId)
                .withCode(dynamicFolderCode, dynamicFolderDisplayName)
                .withTitle(dynamicFolderDisplayName == null ? dynamicFolderCode : dynamicFolderDisplayName)
                .withPatientId(patientExternalIdValue)
                .withUniqueId(generateOID())
                .build();
            registryObjectListTypeBuilder.withFolder(
                folder,
                membership(generateUrnUuid(), submissionSetId, folderId),
                membership(folderDocumentAssociationId, folderId, documentId),
                membership(generateUrnUuid(), submissionSetId, folderDocumentAssociationId)
            );
        }
        RegistryObjectListType registryObjectListType = registryObjectListTypeBuilder.build();

        withRegistryObjectListType(registryObjectListType);

        return super.build();
    }

    private static AssociationType1 membership(String id, String source, String target) {
        AssociationType1 association = new AssociationType1();
        association.setId(id);
        association.setAssociationType(AssociationType.Membership.value());
        association.setSourceObject(source);
        association.setTargetObject(target);
        return association;
    }
}
