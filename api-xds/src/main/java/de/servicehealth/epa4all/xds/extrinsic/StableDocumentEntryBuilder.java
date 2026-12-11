package de.servicehealth.epa4all.xds.extrinsic;

import de.servicehealth.epa4all.xds.CustomCodingScheme;
import de.servicehealth.epa4all.xds.author.AuthorPerson;
import de.servicehealth.epa4all.xds.classification.ClassificationBuilder;
import de.servicehealth.epa4all.xds.classification.de.DocumentEntry;
import de.servicehealth.epa4all.xds.classification.de.ExtrinsicAuthorClassificationBuilder;
import de.servicehealth.epa4all.xds.classification.de.FacilityTypeCodeClassificationBuilder;
import de.servicehealth.epa4all.xds.classification.de.PracticeSettingCodeClassificationBuilder;
import de.servicehealth.epa4all.xds.ebrim.FolderDefinition;
import jakarta.enterprise.context.Dependent;
import jakarta.enterprise.inject.Instance;
import jakarta.inject.Inject;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.ClassificationType;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.ExtrinsicObjectType;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static de.servicehealth.epa4all.xds.CodingScheme.FacilityTypeCodeClassification;
import static de.servicehealth.epa4all.xds.CodingScheme.TypeCodeClassification;
import static de.servicehealth.epa4all.xds.CodingScheme.PracticeSettingClassification;
import static de.servicehealth.epa4all.xds.XDSUtils.createLocalizedString;

@Dependent
public class StableDocumentEntryBuilder extends ExtrinsicObjectTypeBuilder<StableDocumentEntryBuilder> {

    public static final String DE_STABLE_OBJECT_TYPE = "urn:uuid:7edca82f-054d-47f2-a032-9b2a5b5186c1";

    @Inject
    @DocumentEntry
    Instance<ClassificationBuilder<?>> classificationBuilders;

    @Inject
    @DocumentEntry
    ExtrinsicAuthorClassificationBuilder extrinsicAuthorClassificationBuilder;

    @Inject
    @DocumentEntry
    FacilityTypeCodeClassificationBuilder facilityClassificationBuilder;

    @Inject
    @DocumentEntry
    PracticeSettingCodeClassificationBuilder practiceSettingCodeClassificationBuilder;

    @SuppressWarnings({"rawtypes", "unchecked"})
    public StableDocumentEntryBuilder finalize(
        String contentType,
        AuthorPerson authorPerson,
        String telematikId,
        String authorInstitution,
        String praxis,
        String practiceSetting,
        String information,
        String information2,
        List<CustomCodingScheme> customCodingSchemes,
        List<FolderDefinition> folderDefinitions
    ) {
        List<ClassificationType> classificationTypes = new ArrayList<>();

        ClassificationType classificationType = extrinsicAuthorClassificationBuilder
            .withClassifiedObject(documentId)
            .withTelematikId(telematikId)
            .withAuthorPerson(authorPerson)
            .withAuthorInstitution(authorInstitution)
            .build();
        classificationTypes.add(classificationType);

        classificationTypes.add(prepareFacilitySetting(customCodingSchemes, praxis));
        classificationTypes.add(preparePracticeSetting(customCodingSchemes, practiceSetting));

        folderDefinitions.stream()
            .filter(fd -> fd.getName().equals("documentEntry.mimeType") && fd.getValue() instanceof List)
            .findFirst()
            .ifPresent(fd -> {
                List<String> list = (List<String>) fd.getValue();
                mimeType = list.stream().filter(m -> m.equals(contentType)).findFirst().orElse(list.getFirst());
            });

        Set<String> mandatoryClassificationTypes = Set.of(
            "authorPerson", "healthcareFacilityTypeCode", "practiceSettingCode"
        );

        folderDefinitions.stream()
            .filter(fd -> mandatoryClassificationTypes.stream().noneMatch(fd.getName()::contains))
            .forEach(fd -> {
                String name = fd.getName();
                // a list of event codes is a choice (e.g. the modalities of medical images), not versions of one code
                Object obj = name.equals("documentEntry.eventCodeList") ? fd.getValue() : currentCode(fd.getValue());
                if (obj instanceof Map map) {
                    String codeSystem = (String) map.get("codeSystem");

                    Optional<CustomCodingScheme> customCodingScheme = customCodingSchemes.stream()
                        .filter(cs -> cs.getCodingScheme().getCode().equals(codeSystem))
                        .findFirst();

                    String code = (String) map.get("code");
                    String nodeRepresentation = customCodingScheme.isPresent()
                        ? customCodingScheme.get().getNodeRepresentationOrDefault(code)
                        : code;
                    
                    // the classification name is the short displayName: the registry rejects long LocalizedStrings,
                    // e.g. the description of classCode DUR ("value range or content length violation")
                    String text = (String) map.get("displayName");
                    List descList = (List) map.get("desc");
                    if (text == null && descList != null && !descList.isEmpty()) {
                        Map descMap = (Map) descList.getFirst();
                        text = (String) descMap.get("#text");
                    }

                    if (customCodingScheme.isPresent()) {
                        text = customCodingScheme.get().getNameOrDefault(text);
                    } else {
                        if (name.contains("classCode") && information != null) {
                            text = information;
                        }
                        if (name.contains("typeCode") && information2 != null) {
                            text = information2;
                        }
                    }
                    final String textValue = text;

                    classificationBuilders.stream()
                        .filter(cb -> cb.getName().equals(name))
                        .forEach(b -> classificationTypes.add(
                            b
                                .withMimeType(mimeType)
                                .withClassifiedObject(documentId)
                                .withNodeRepresentation(nodeRepresentation)
                                .withCodingScheme(codeSystem)
                                .withLocalizedString(createLocalizedString(languageCode, textValue))
                                .build()
                        ));
                }
            });

        // Some IGs (Notfalldatensatz, medizinische Bilder) deliberately prescribe no typeCode, but the registry
        // requires one: the uploading system then chooses it and sends it as TypeCodeClassification header.
        boolean igHasTypeCode = folderDefinitions.stream().anyMatch(fd -> fd.getName().equals("documentEntry.typeCode"));
        if (!igHasTypeCode) {
            // Without the header (e.g. a plain REST upload) fall back to a type that fits the classCode of the IG:
            // Bilddaten for images (classCode BIL), otherwise Arztberichte.
            boolean images = folderDefinitions.stream()
                .anyMatch(fd -> fd.getName().equals("documentEntry.classCode") && String.valueOf(fd.getValue()).contains("BIL"));
            String defaultCode = images ? "BILD" : "BERI";
            String defaultName = images ? "Bilddaten" : "Arztberichte";
            CustomCodingScheme typeCode = customCodingSchemes.stream()
                .filter(cs -> cs.getCodingScheme() == TypeCodeClassification)
                .findFirst()
                .orElse(null);
            String code = typeCode == null ? defaultCode : typeCode.getNodeRepresentationOrDefault(defaultCode);
            String name = typeCode == null ? defaultName : typeCode.getNameOrDefault(defaultName);
            classificationBuilders.stream()
                .filter(cb -> cb.getName().equals("documentEntry.typeCode"))
                .forEach(b -> classificationTypes.add(
                    b
                        .withMimeType(mimeType)
                        .withClassifiedObject(documentId)
                        .withNodeRepresentation(code)
                        .withCodingScheme(TypeCodeClassification.getCode())
                        .withLocalizedString(createLocalizedString(languageCode, name))
                        .build()
                ));
        }

        // Without a formatCode in the IG (medizinische Bilder) the registry still needs one: mimeTypeSufficient.
        boolean igHasFormatCode = folderDefinitions.stream().anyMatch(fd -> fd.getName().equals("documentEntry.formatCode"));
        if (!igHasFormatCode) {
            classificationBuilders.stream()
                .filter(cb -> cb.getName().equals("documentEntry.formatCode"))
                .forEach(b -> classificationTypes.add(
                    b
                        .withMimeType(mimeType)
                        .withClassifiedObject(documentId)
                        .withNodeRepresentation(null)
                        .withCodingScheme(null)
                        .withLocalizedString(createLocalizedString(languageCode, "Format aus MIME-Type"))
                        .build()
                ));
        }

        return withClassifications(classificationTypes.toArray(ClassificationType[]::new));
    }

    /**
     * Some IGs list several codes for one classification, e.g. the Zahnbonusheft typeCode PATD (deprecated since
     * 2023-01-01) and ABRE. Exactly one is registered: the first code that is not deprecated today.
     */
    static Object currentCode(Object value) {
        if (!(value instanceof List<?> list) || list.isEmpty() || !(list.getFirst() instanceof Map)) {
            return value;
        }
        String today = java.time.LocalDate.now().toString();
        for (Object v : list) {
            if (v instanceof Map<?, ?> m
                && (!(m.get("deprecatedFrom") instanceof String from) || from.compareTo(today) > 0)) {
                return v;
            }
        }
        return list.getLast();
    }

    private ClassificationType preparePracticeSetting(
        List<CustomCodingScheme> customCodingSchemes,
        String practiceSetting
    ) {
        Optional<CustomCodingScheme> practiceSettingScheme = customCodingSchemes.stream()
            .filter(cs -> cs.getCodingScheme().equals(PracticeSettingClassification))
            .findFirst();

        ClassificationType classificationType;
        if (practiceSettingScheme.isPresent()) {
            String nodeRepresentation = practiceSettingScheme.get().getNodeRepresentationOrDefault("ALLG");
            String name = practiceSettingScheme.get().getNameOrDefault("Allgemeinmedizin");
            classificationType = practiceSettingCodeClassificationBuilder
                .withClassifiedObject(documentId)
                .withNodeRepresentation(nodeRepresentation)
                .withCodingScheme(practiceSettingScheme.get().getCodingScheme().getCode())
                .withLocalizedString(createLocalizedString(languageCode, name))
                .build();
        } else {
            String name = practiceSetting == null ? "Allgemeinmedizin" : practiceSetting;
            classificationType = practiceSettingCodeClassificationBuilder
                .withClassifiedObject(documentId)
                .withNodeRepresentation("ALLG")
                .withCodingScheme("1.3.6.1.4.1.19376.3.276.1.5.4")
                .withLocalizedString(createLocalizedString(languageCode, name))
                .build();
        }
        return classificationType;
    }

    private ClassificationType prepareFacilitySetting(
        List<CustomCodingScheme> customCodingSchemes,
        String praxis
    ) {
        Optional<CustomCodingScheme> facilityScheme = customCodingSchemes.stream()
            .filter(cs -> cs.getCodingScheme().equals(FacilityTypeCodeClassification))
            .findFirst();

        ClassificationType classificationType;
        if (facilityScheme.isPresent()) {
            String nodeRepresentation = facilityScheme.get().getNodeRepresentationOrDefault("PRA");
            String name = facilityScheme.get().getNameOrDefault("Arztpraxis");
            classificationType = facilityClassificationBuilder
                .withClassifiedObject(documentId)
                .withNodeRepresentation(nodeRepresentation)
                .withCodingScheme(facilityScheme.get().getCodingScheme().getCode())
                .withLocalizedString(createLocalizedString(languageCode, name))
                .build();
        } else {
            String name = praxis == null ? "Arztpraxis" : praxis;
            classificationType = facilityClassificationBuilder
                .withClassifiedObject(documentId)
                .withNodeRepresentation("PRA")
                .withCodingScheme("1.3.6.1.4.1.19376.3.276.1.5.2")
                .withLocalizedString(createLocalizedString(languageCode, name))
                .build();
        }
        return classificationType;
    }

    @Override
    public ExtrinsicObjectType build() {
        ExtrinsicObjectType extrinsicObjectType = super.build();
        extrinsicObjectType.setObjectType(DE_STABLE_OBJECT_TYPE);
        return extrinsicObjectType;
    }
}
