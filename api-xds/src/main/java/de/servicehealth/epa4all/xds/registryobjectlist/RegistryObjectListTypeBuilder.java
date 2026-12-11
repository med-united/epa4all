package de.servicehealth.epa4all.xds.registryobjectlist;

import jakarta.xml.bind.JAXBElement;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.AssociationType1;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.ExtrinsicObjectType;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.IdentifiableType;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.RegistryObjectListType;
import oasis.names.tc.ebxml_regrep.xsd.rim._3.RegistryPackageType;

import javax.xml.namespace.QName;
import java.util.ArrayList;
import java.util.List;

public class RegistryObjectListTypeBuilder {

    private static final String NAMESPACE = "urn:oasis:names:tc:ebxml-regrep:xsd:rim:3.0";

    private RegistryPackageType registryPackageType;
    private ExtrinsicObjectType extrinsicObjectType;
    private AssociationType1 associationType1;
    private final List<RegistryPackageType> folders = new ArrayList<>();
    private final List<AssociationType1> additionalAssociations = new ArrayList<>();

    public RegistryObjectListTypeBuilder withFolder(RegistryPackageType folder, AssociationType1... associations) {
        folders.add(folder);
        additionalAssociations.addAll(List.of(associations));
        return this;
    }

    /** Associations without a new folder, e.g. adding the document to a folder that already exists in the registry. */
    public RegistryObjectListTypeBuilder withAssociations(AssociationType1... associations) {
        additionalAssociations.addAll(List.of(associations));
        return this;
    }

    public RegistryObjectListTypeBuilder withRegistryPackageType(RegistryPackageType registryPackageType) {
        this.registryPackageType = registryPackageType;
        return this;
    }

    public RegistryObjectListTypeBuilder withExtrinsicObjectType(ExtrinsicObjectType extrinsicObjectType) {
        this.extrinsicObjectType = extrinsicObjectType;
        return this;
    }

    public RegistryObjectListTypeBuilder withAssociationType1(AssociationType1 associationType1) {
        this.associationType1 = associationType1;
        return this;
    }

    private <T extends IdentifiableType> void addIdentifiable(
        RegistryObjectListType registryObjectListType,
        Class<T> clazz,
        T identifiable,
        String name
    ) {
        JAXBElement<T> registryPackage = new JAXBElement<>(
            new QName(NAMESPACE, name), clazz, identifiable
        );
        registryObjectListType.getIdentifiable().add(registryPackage);
    }

    public RegistryObjectListType build() {
        RegistryObjectListType registryObjectListType = new RegistryObjectListType();

        addIdentifiable(registryObjectListType, RegistryPackageType.class, registryPackageType, "RegistryPackage");
        addIdentifiable(registryObjectListType, ExtrinsicObjectType.class, extrinsicObjectType, "ExtrinsicObject");
        addIdentifiable(registryObjectListType, AssociationType1.class, associationType1, "Association");
        folders.forEach(folder -> addIdentifiable(registryObjectListType, RegistryPackageType.class, folder, "RegistryPackage"));
        additionalAssociations.forEach(association -> addIdentifiable(registryObjectListType, AssociationType1.class, association, "Association"));

        return registryObjectListType;
    }
}
