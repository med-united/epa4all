package de.servicehealth.epa4all.server.filetracker.upload;

import de.gematik.ws.fa.vsdm.vsd.v5.UCPersoenlicheVersichertendatenXML;
import de.servicehealth.epa4all.server.filetracker.EpaFileTracker;
import de.servicehealth.epa4all.server.insurance.InsuranceData;
import de.servicehealth.epa4all.server.rest.EpaContext;
import de.servicehealth.epa4all.xds.ebrim.StructureDefinition;
import ihe.iti.xds_b._2007.IDocumentManagementPortType;
import ihe.iti.xds_b._2007.ProvideAndRegisterDocumentSetRequestType;
import jakarta.enterprise.context.ApplicationScoped;

import de.servicehealth.epa4all.xds.registrypackage.DynamicFolderBuilder;
import jakarta.xml.bind.JAXBElement;
import oasis.names.tc.ebxml_regrep.xsd.query._3.AdhocQueryResponse;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.IdentifiableType;

import java.util.Map;
import java.util.Objects;
import oasis.names.tc.ebxml_regrep.xsd.rs._3.RegistryResponseType;

@ApplicationScoped
public class EpaFileUploader extends EpaFileTracker<FileUpload> {

    @Override
    protected RegistryResponseType handleTransfer(
        FileUpload fileUpload,
        IDocumentManagementPortType documentPortType
    ) throws Exception {
        EpaContext epaContext = fileUpload.getEpaContext();
        StructureDefinition structureDefinition = structureDefinitionService.getStructureDefinition(
            fileUpload.getTaskId(), fileUpload.getIg(), fileUpload.getExtrinsicContext()
        );
        ProvideAndRegisterDocumentSetRequestType request = prepareProvideAndRegisterDocumentSetRequest(
            fileUpload, epaContext, structureDefinition, documentPortType
        );
        RegistryResponseType response = documentPortType.documentRepositoryProvideAndRegisterDocumentSetB(request);
        handleUploadResponse(fileUpload, fileUpload.getDocumentBytes(), response, structureDefinition);
        return response;
    }

    private ProvideAndRegisterDocumentSetRequestType prepareProvideAndRegisterDocumentSetRequest(
        FileUpload fileUpload,
        EpaContext epaContext,
        StructureDefinition structureDefinition,
        IDocumentManagementPortType documentPortType
    ) {
        String kvnr = fileUpload.getKvnr();
        UCPersoenlicheVersichertendatenXML.Versicherter.Person person = getPerson(epaContext, kvnr);
        @SuppressWarnings("unchecked")
        Map<String, Object> folder = structureDefinition.getMetadata() != null
            && structureDefinition.getMetadata().getValue() instanceof Map<?, ?> map ? (Map<String, Object>) map : Map.of();
        return xdsDocumentService.get().prepareDocumentSetRequest(
            structureDefinition.getElements().getFirst().getMetadata(),
            fileUpload.getDocumentBytes(),
            fileUpload.getTelematikId(),
            kvnr,
            fileUpload.getFileName(),
            fileUpload.getTitle(),
            fileUpload.getAuthorInstitution(),
            fileUpload.getAuthorLanr(),
            fileUpload.getAuthorFirstName(),
            fileUpload.getAuthorLastName(),
            fileUpload.getAuthorTitle(),
            fileUpload.getPraxis(),
            fileUpload.getPracticeSetting(),
            fileUpload.getInformation(),
            fileUpload.getInformation2(),
            fileUpload.getCustomCodingSchemes(),
            fileUpload.getContentType(),
            fileUpload.getLanguageCode(),
            person.getVorname(),
            person.getNachname(),
            person.getTitel(),
            (String) folder.get("code"),
            (String) folder.get("displayName"),
            findDynamicFolder(kvnr, (String) folder.get("code"), documentPortType)
        );
    }

    /**
     * entryUUID of an approved dynamic folder (e.g. pregnancy_childbirth) that already exists in the record, or null.
     * The ePA accepts only one folder per title, so further documents go into the existing one.
     */
    private String findDynamicFolder(String kvnr, String folderCode, IDocumentManagementPortType documentPortType) {
        if (!DynamicFolderBuilder.isDynamic(folderCode)) {
            return null;
        }
        AdhocQueryResponse response = documentPortType.documentRegistryRegistryStoredQuery(
            xdsDocumentService.get().prepareFindFoldersRequest(kvnr, folderCode)
        );
        if (response == null || response.getRegistryObjectList() == null) {
            return null;
        }
        return response.getRegistryObjectList().getIdentifiable().stream()
            .map(JAXBElement::getValue)
            .map(IdentifiableType::getId)
            .filter(Objects::nonNull)
            .findFirst()
            .orElse(null);
    }

    private static UCPersoenlicheVersichertendatenXML.Versicherter.Person getPerson(EpaContext epaContext, String kvnr) {
        InsuranceData insuranceData = epaContext.getInsuranceData();
        if (insuranceData == null || insuranceData.getPersoenlicheVersichertendaten() == null) {
            String msg = "[%s] versichertendaten is empty, please insert the card of the\npatient into a eHealth Card Terminal to generate this data.";
            throw new IllegalStateException(String.format(msg, kvnr));
        }
        return insuranceData.getPersoenlicheVersichertendaten().getVersicherter().getPerson();
    }
}