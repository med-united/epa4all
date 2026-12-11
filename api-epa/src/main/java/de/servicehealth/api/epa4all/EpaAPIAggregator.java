package de.servicehealth.api.epa4all;

import de.servicehealth.api.AccountInformationApi;
import de.servicehealth.api.ConsentDecisionsApi;
import de.servicehealth.api.epa4all.authorization.AuthorizationSmcbAPI;
import de.servicehealth.api.epa4all.entitlement.EntitlementsAPI;
import de.servicehealth.api.epa4all.entitlement.EntitlementsFdvAPI;
import de.servicehealth.api.epa4all.proxy.IAdminProxy;
import de.servicehealth.api.epa4all.proxy.IFhirProxy;
import de.servicehealth.api.epa4all.proxy.RenderProxyService;
import de.servicehealth.vau.VauFacade;
import ihe.iti.xds_b._2007.IDocumentManagementInsurantPortType;
import ihe.iti.xds_b._2007.IDocumentManagementPortType;
import jakarta.xml.ws.BindingProvider;

import java.util.Map;
import java.util.function.Supplier;

import static de.servicehealth.vau.VauClient.TASK_ID;

public class EpaAPIAggregator implements EpaAPI {

    private final String backend;
    private final VauFacade vauFacade;
    private final Supplier<IDocumentManagementPortType> documentManagementPortType;
    private final IDocumentManagementInsurantPortType documentManagementInsurantPortType;
    private final AccountInformationApi accountInformationApi;
    private final ConsentDecisionsApi consentDecisionsApi;
    private final AuthorizationSmcbAPI authorizationSmcBApi;
    private final EntitlementsFdvAPI entitlementsFdvApi;
    private final EntitlementsAPI entitlementsApi;
    private final IAdminProxy adminProxy;
    private final IFhirProxy fhirProxy;
    private final IFhirProxy mhdProxy;
    private final RenderProxyService renderProxy;

    public EpaAPIAggregator(
        String backend,
        VauFacade vauFacade,
        Supplier<IDocumentManagementPortType> documentManagementPortType,
        IDocumentManagementInsurantPortType documentManagementInsurantPortType,
        AccountInformationApi accountInformationApi,
        ConsentDecisionsApi consentDecisionsApi,
        AuthorizationSmcbAPI authorizationSmcBApi,
        EntitlementsFdvAPI entitlementsFdvApi,
        EntitlementsAPI entitlementsApi,
        IAdminProxy adminProxy,
        IFhirProxy fhirProxy,
        IFhirProxy mhdProxy,
        RenderProxyService renderProxy
    ) {
        this.backend = backend;
        this.vauFacade = vauFacade;
        this.documentManagementPortType = documentManagementPortType;
        this.documentManagementInsurantPortType = documentManagementInsurantPortType;
        this.accountInformationApi = accountInformationApi;
        this.consentDecisionsApi = consentDecisionsApi;
        this.authorizationSmcBApi = authorizationSmcBApi;
        this.entitlementsFdvApi = entitlementsFdvApi;
        this.entitlementsApi = entitlementsApi;
        this.adminProxy = adminProxy;
        this.fhirProxy = fhirProxy;
        this.mhdProxy = mhdProxy;
        this.renderProxy = renderProxy;
    }

    @Override
    public String getBackend() {
        return backend;
    }

    @Override
    public VauFacade getVauFacade() {
        return vauFacade;
    }

    @Override
    public IDocumentManagementInsurantPortType getDocumentManagementInsurantPortType() {
        return documentManagementInsurantPortType;
    }

    @Override
    public IDocumentManagementPortType getDocumentManagementPortType(String taskId, Map<String, String> xHeaders) {
        IDocumentManagementPortType documentPortType = documentManagementPortType.get();
        if (documentPortType instanceof BindingProvider bindingProvider) {
            Map<String, Object> requestContext = bindingProvider.getRequestContext();
            requestContext.putAll(xHeaders);
            if (taskId != null) {
                requestContext.put(TASK_ID, taskId);
            }
        }
        return documentPortType;
    }

    @Override
    public AccountInformationApi getAccountInformationAPI() {
        return accountInformationApi;
    }

    @Override
    public ConsentDecisionsApi getContentDecisionAPI() {
        return consentDecisionsApi;
    }

    @Override
    public AuthorizationSmcbAPI getAuthorizationSmcbAPI() {
        return authorizationSmcBApi;
    }

    @Override
    public EntitlementsFdvAPI getEntitlementsFdvAPI() {
        return entitlementsFdvApi;
    }

    @Override
    public EntitlementsAPI getEntitlementsAPI() {
        return entitlementsApi;
    }

    @Override
    public IAdminProxy getAdminProxy() {
        return adminProxy;
    }

    @Override
    public IFhirProxy getFhirProxy() {
        return fhirProxy;
    }

    @Override
    public IFhirProxy getMhdProxy() {
        return mhdProxy;
    }

    @Override
    public RenderProxyService getRenderProxy() {
        return renderProxy;
    }
}
