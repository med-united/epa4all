package de.servicehealth.epa4all.xds.structure;

import oasis.names.tc.ebxml_regrep.xsd.query._3.AdhocQueryResponse;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.ExternalIdentifierType;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.ExtrinsicObjectType;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.InternationalStringType;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.LocalizedStringType;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.ObjectFactory;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.RegistryObjectListType;
import org.junit.jupiter.api.Test;

import static de.servicehealth.epa4all.xds.structure.ExtrinsicHelper.getExtrinsicObject;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ExtrinsicHelperTest {

    private static final ObjectFactory RIM = new ObjectFactory();

    private static ExtrinsicObjectType entry(String id, String uniqueId) {
        LocalizedStringType name = new LocalizedStringType();
        name.setValue("XDSDocumentEntry.uniqueId");
        InternationalStringType internationalName = new InternationalStringType();
        internationalName.getLocalizedString().add(name);
        ExternalIdentifierType identifier = new ExternalIdentifierType();
        identifier.setName(internationalName);
        identifier.setValue(uniqueId);
        ExtrinsicObjectType extrinsicObject = new ExtrinsicObjectType();
        extrinsicObject.setId(id);
        extrinsicObject.getExternalIdentifier().add(identifier);
        return extrinsicObject;
    }

    private static AdhocQueryResponse response(ExtrinsicObjectType... entries) {
        RegistryObjectListType list = new RegistryObjectListType();
        for (ExtrinsicObjectType entry : entries) {
            list.getIdentifiable().add(RIM.createExtrinsicObject(entry));
        }
        AdhocQueryResponse response = new AdhocQueryResponse();
        response.setRegistryObjectList(list);
        return response;
    }

    @Test
    void entryWithTheRequestedUniqueIdIsFound() {
        AdhocQueryResponse response = response(
            entry("epka", "2.2511233003650435484847.816415359138677085"),
            entry("mothersrecord", "2.2512475304302947212714.11320927486494199490")
        );
        // the first entry was returned for every uniqueId before
        assertEquals("mothersrecord", getExtrinsicObject(response, "2.2512475304302947212714.11320927486494199490").getId());
        assertEquals("epka", getExtrinsicObject(response, "2.2511233003650435484847.816415359138677085").getId());
    }

    @Test
    void unknownOrPartialUniqueIdIsNotFound() {
        AdhocQueryResponse response = response(entry("a", "2.25.12345"));
        assertThrows(XdsException.class, () -> getExtrinsicObject(response, "2.25.99"));
        assertThrows(XdsException.class, () -> getExtrinsicObject(response, "2.25.1234"));
    }

    @Test
    void oidPrefixIsIgnored() {
        assertTrue(ExtrinsicHelper.sameUniqueId("urn:oid:2.25.1", "2.25.1"));
        assertTrue(ExtrinsicHelper.sameUniqueId("2.25.1", "urn:oid:2.25.1"));
        assertFalse(ExtrinsicHelper.sameUniqueId("2.25.12", "2.25.1"));
        assertFalse(ExtrinsicHelper.sameUniqueId(null, "2.25.1"));
    }
}
