package de.servicehealth.epa4all.xds.classification.de;

import de.servicehealth.epa4all.xds.classification.ClassificationBuilder;
import jakarta.enterprise.context.Dependent;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.ClassificationType;

import static de.servicehealth.epa4all.xds.XDSUtils.isXmlCompliant;

@Dependent
@DocumentEntry
public class FormatCodeClassificationBuilder extends ClassificationBuilder<FormatCodeClassificationBuilder> {

    public static final String FORMAT_CODE_CLASSIFICATION_SCHEME = "urn:uuid:a09d5840-386c-46f2-b5ad-9c3699a4309d";
    public static final String MIME_TYPE_SUFFICIENT_REPRESENTATION = "urn:ihe:iti:xds:2017:mimeTypeSufficient";
    public static final String IHE_FORMAT_CODE_SYSTEM = "1.3.6.1.4.1.19376.1.2.3";

    @Override
    public String getName() {
        return "documentEntry.formatCode";
    }

    @Override
    public FormatCodeClassificationBuilder withNodeRepresentation(String nodeRepresentation) {
        if (mimeType == null || isXmlCompliant(mimeType)) {
            return super.withNodeRepresentation(nodeRepresentation);
        } else {
            super.withNodeRepresentation(MIME_TYPE_SUFFICIENT_REPRESENTATION);
        }
        return this;
    }

    @Override
    public ClassificationType build() {
        // the formatCode of the IG must be registered as is (A_14760); mimeTypeSufficient only without one
        if (nodeRepresentation == null) {
            withNodeRepresentation(MIME_TYPE_SUFFICIENT_REPRESENTATION);
        }
        // the registry needs exactly one codingScheme slot, also for mimeTypeSufficient (IHE format codes)
        if (codingScheme == null && MIME_TYPE_SUFFICIENT_REPRESENTATION.equals(nodeRepresentation)) {
            withCodingScheme(IHE_FORMAT_CODE_SYSTEM);
        }

        ClassificationType formatCodeClassificationType = super.build();

        formatCodeClassificationType.setId("formatCode-0");
        formatCodeClassificationType.setClassificationScheme(FORMAT_CODE_CLASSIFICATION_SCHEME);

        return formatCodeClassificationType;
    }
}
