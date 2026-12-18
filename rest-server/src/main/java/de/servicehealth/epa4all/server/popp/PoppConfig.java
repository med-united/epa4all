package de.servicehealth.epa4all.server.popp;

import jakarta.enterprise.context.ApplicationScoped;
import lombok.Getter;
import org.eclipse.microprofile.config.inject.ConfigProperty;

@Getter
@ApplicationScoped
public class PoppConfig {

    @ConfigProperty(name = "popp.authorization.filter.enabled", defaultValue = "false")
    boolean poppAuthorizationFilterEnabled;

    @ConfigProperty(name = "popp.service.url")
    String poppServiceUrl;

    @ConfigProperty(name = "popp.token.max-age.sec", defaultValue = "86400")
    int poppTokenMaxAgeSec;
}
