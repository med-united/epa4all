package de.servicehealth.api.epa4all;

import jakarta.enterprise.context.ApplicationScoped;
import lombok.Getter;
import org.eclipse.microprofile.config.inject.ConfigProperty;

import java.util.List;

@Getter
@ApplicationScoped
public class EpaConfig {

    @ConfigProperty(name = "epa.backend")
    List<String> epaBackends;

    @ConfigProperty(name = "authorization-service.url")
    String authorizationServiceUrl;

    @ConfigProperty(name = "information-service.url")
    String informationServiceUrl;

    @ConfigProperty(name = "admin-service.url")
    String adminServiceUrl;

    @ConfigProperty(name = "entitlement-service.url")
    String entitlementServiceUrl;

    @ConfigProperty(name = "medication-service.api.url")
    String medicationServiceApiUrl;

    // ePA MHD FHIR API (gemSpec ePA MHD IG 1.1.2): DocumentReference search incl. full-text search (_content)
    @ConfigProperty(name = "mhd-service.api.url", defaultValue = "https+vau://[epa-backend]/epa/mhd/api/v1/fhir")
    String mhdServiceApiUrl;

    @ConfigProperty(name = "medication-service.render.emp.url")
    String medicationServiceRenderEmpUrl;

    @ConfigProperty(name = "medication-service.render.eml.url")
    String medicationServiceRenderEmlUrl;

    @ConfigProperty(name = "document-management-service.url")
    String documentManagementServiceUrl;

    @ConfigProperty(name = "document-management-insurant-service.url")
    String documentManagementInsurantServiceUrl;

    @ConfigProperty(name = "epa.user.agent", defaultValue = "GEMIncenereSud1PErUR/1.0.0")
    String epaUserAgent;

    @ConfigProperty(name = "epa.entitlement.mandatory", defaultValue = "false")
    boolean epaEntitlementMandatory;
}
