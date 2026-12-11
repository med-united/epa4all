package de.servicehealth.epa4all.xds.classification.de;

import de.servicehealth.epa4all.xds.classification.ClassificationBuilder;
import jakarta.enterprise.context.Dependent;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.ClassificationType;

/**
 * documentEntry.eventCodeList with the single code an IG prescribes, e.g. the DMP indication "01" (DM2) of the
 * eDMP IGs: the ePA rejects an eDMP without it ("Structured document is not permitted for dynamic folder").
 */
@Dependent
@DocumentEntry
public class EventCodeListClassificationBuilder extends ClassificationBuilder<EventCodeListClassificationBuilder> {

    public static final String EVENT_CODE_LIST_CLASSIFICATION_SCHEME = "urn:uuid:2c6b8cb7-8b2a-4051-b291-b1ae6a575ef4";

    @Override
    public ClassificationType build() {
        ClassificationType eventCodeListClassificationType = super.build();

        eventCodeListClassificationType.setId("eventCodeList-0");
        eventCodeListClassificationType.setClassificationScheme(EVENT_CODE_LIST_CLASSIFICATION_SCHEME);
        return eventCodeListClassificationType;
    }

    @Override
    public String getName() {
        return "documentEntry.eventCodeList";
    }
}
