package de.servicehealth.epa4all.server.cetp;

import de.gematik.ws.conn.cardservice.v8.GetPinStatus;
import de.gematik.ws.conn.cardservice.v8.GetPinStatusResponse;
import de.gematik.ws.conn.cardservice.v8.VerifyPin;
import de.gematik.ws.conn.cardservicecommon.v2.CardTypeType;
import de.gematik.ws.conn.cardterminalservice.v1.EjectCard;
import de.gematik.ws.conn.cardterminalservice.v1.EjectCardResponse;
import de.gematik.ws.conn.cardterminalservice.v1.RequestCard;
import de.gematik.ws.conn.cardterminalservice.v1.RequestCardResponse;
import de.gematik.ws.conn.cardterminalservice.v1.Slot;
import de.gematik.ws.conn.cardterminalservice.wsdl.v1_1.CardTerminalServicePortType;
import de.gematik.ws.conn.certificateservice.v6.ReadCardCertificate;
import de.gematik.ws.conn.certificateservice.v6.ReadCardCertificateResponse;
import de.gematik.ws.conn.certificateservice.wsdl.v6_0.CertificateServicePortType;
import de.gematik.ws.conn.certificateservicecommon.v2.CertRefEnum;
import de.gematik.ws.conn.connectorcommon.v5.Status;
import de.gematik.ws.conn.connectorcontext.v2.ContextType;
import de.gematik.ws.conn.signatureservice.v7.GetJobNumber;
import de.gematik.ws.conn.signatureservice.v7.GetJobNumberResponse;
import de.gematik.ws.conn.signatureservice.v7.SignDocument;
import de.gematik.ws.conn.signatureservice.v7.SignDocumentResponse;
import de.gematik.ws.conn.signatureservice.v7.SignRequest;
import oasis.names.tc.dss._1_0.core.schema.Base64Data;
import de.gematik.ws.conn.eventservice.v7.GetCardTerminals;
import de.gematik.ws.conn.eventservice.v7.GetCardTerminalsResponse;
import de.gematik.ws.conn.eventservice.v7.GetCards;
import de.gematik.ws.conn.eventservice.v7.GetCardsResponse;
import de.gematik.ws.conn.eventservice.v7.GetSubscription;
import de.gematik.ws.conn.eventservice.v7.GetSubscriptionResponse;
import de.gematik.ws.conn.eventservice.v7.RenewSubscriptions;
import de.gematik.ws.conn.eventservice.v7.RenewSubscriptionsResponse;
import de.gematik.ws.conn.eventservice.v7.Subscribe;
import de.gematik.ws.conn.eventservice.v7.SubscribeResponse;
import de.gematik.ws.conn.eventservice.v7.SubscriptionRenewal;
import de.gematik.ws.conn.eventservice.v7.SubscriptionType;
import de.gematik.ws.conn.eventservice.v7.Unsubscribe;
import de.gematik.ws.conn.eventservice.v7.UnsubscribeResponse;
import de.gematik.ws.conn.eventservice.wsdl.v7_2.EventServicePortType;
import de.gematik.ws.conn.eventservice.wsdl.v7_2.FaultMessage;
import de.gematik.ws.tel.error.v2.Error;
import de.health.service.cetp.CertificateInfo;
import de.health.service.cetp.IKonnektorClient;
import de.health.service.cetp.domain.CetpStatus;
import de.health.service.cetp.domain.SubscriptionResult;
import de.health.service.cetp.domain.cardterminal.EgkHandle;
import de.health.service.cetp.domain.eventservice.Subscription;
import de.health.service.cetp.domain.eventservice.card.Card;
import de.health.service.cetp.domain.eventservice.card.CardType;
import de.health.service.cetp.domain.eventservice.cardTerminal.CardTerminal;
import de.health.service.cetp.domain.fault.CetpFault;
import de.health.service.config.api.IUserConfigurations;
import de.health.service.config.api.UserRuntimeConfig;
import de.servicehealth.epa4all.server.cetp.mapper.card.CardTypeMapper;
import de.servicehealth.epa4all.server.cetp.mapper.card.CardsResponseMapper;
import de.servicehealth.epa4all.server.cetp.mapper.cardTerminal.CardTerminalsResponseMapper;
import de.servicehealth.epa4all.server.cetp.mapper.status.StatusMapper;
import de.servicehealth.epa4all.server.cetp.mapper.subscription.SubscriptionMapper;
import de.servicehealth.epa4all.server.cetp.mapper.subscription.SubscriptionResultMapper;
import de.servicehealth.epa4all.server.serviceport.IKonnektorAPI;
import de.servicehealth.epa4all.server.serviceport.MultiKonnektorService;
import de.servicehealth.epa4all.server.vsd.VsdConfig;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.xml.ws.Holder;
import lombok.Getter;
import org.apache.commons.lang3.tuple.Pair;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.xml.datatype.XMLGregorianCalendar;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigInteger;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

import de.gematik.ws.conn.certificateservice.v6.CryptType;
import static de.gematik.ws.conn.certificateservice.v6.CryptType.ECC;
import static de.gematik.ws.conn.certificateservice.v6.CryptType.RSA;
import static de.gematik.ws.conn.certificateservicecommon.v2.CertRefEnum.C_AUT;
import static de.gematik.ws.conn.certificateservicecommon.v2.CertRefEnum.C_QES;
import static de.health.service.cetp.SubscriptionManager.FAILED_PREFIX;
import static de.health.service.cetp.domain.eventservice.card.CardType.EGK;
import static de.health.service.cetp.domain.eventservice.card.CardType.SMC_B;
import static de.servicehealth.epa4all.server.idp.IdpClient.BOUNCY_CASTLE_PROVIDER;
import static de.servicehealth.utils.SSLUtils.extractTelematikIdFromCertificate;

@ApplicationScoped
public class KonnektorClient implements IKonnektorClient {

    private static final Logger log = LoggerFactory.getLogger(KonnektorClient.class.getName());

    @Getter
    private final ConcurrentHashMap<String, String> smcbTelematikMap = new ConcurrentHashMap<>();

    private final Object emptyInput = new Object();

    private final MultiKonnektorService multiKonnektorService;

    private final SubscriptionResultMapper subscriptionResultMapper;
    private final SubscriptionMapper subscriptionMapper;
    private final CardsResponseMapper cardsResponseMapper;
    private final CardTerminalsResponseMapper cardTerminalsResponseMapper;
    private final CardTypeMapper cardTypeMapper;
    private final StatusMapper statusMapper;
    private final VsdConfig vsdConfig;

    public KonnektorClient(
        MultiKonnektorService multiKonnektorService,
        SubscriptionResultMapper subscriptionResultMapper,
        SubscriptionMapper subscriptionMapper,
        CardsResponseMapper cardsResponseMapper,
        CardTerminalsResponseMapper cardTerminalsResponseMapper,
        CardTypeMapper cardTypeMapper,
        StatusMapper statusMapper,
        VsdConfig vsdConfig
    ) {
        this.multiKonnektorService = multiKonnektorService;
        this.subscriptionResultMapper = subscriptionResultMapper;
        this.subscriptionMapper = subscriptionMapper;
        this.cardsResponseMapper = cardsResponseMapper;
        this.cardTerminalsResponseMapper = cardTerminalsResponseMapper;
        this.cardTypeMapper = cardTypeMapper;
        this.statusMapper = statusMapper;
        this.vsdConfig = vsdConfig;
    }

    @Override
    public boolean isReady() {
        return multiKonnektorService.isReady();
    }

    @Override
    public List<Subscription> getSubscriptions(UserRuntimeConfig runtimeConfig) throws CetpFault {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(runtimeConfig.getUserConfigurations());
        EventServicePortType eventService = servicePorts.getEventServiceSilent();
        GetSubscription getSubscriptionRequest = new GetSubscription();
        getSubscriptionRequest.setContext(servicePorts.getContextType());
        getSubscriptionRequest.setMandantWide(false);

        try {
            GetSubscriptionResponse subscription = eventService.getSubscription(getSubscriptionRequest);
            return subscription.getSubscriptions().getSubscription()
                .stream().map(subscriptionMapper::toDomain)
                .collect(Collectors.toList());

        } catch (FaultMessage faultMessage) {
            throw new CetpFault(faultMessage.getMessage());
        }
    }

    public String getTelematikId(UserRuntimeConfig userRuntimeConfig, String smcbHandle) {
        return smcbTelematikMap.computeIfAbsent(smcbHandle, handle -> {
            CertificateInfo certificateInfo = getSmcbX509Certificate(userRuntimeConfig, smcbHandle);
            return extractTelematikIdFromCertificate(certificateInfo.getCertificate());
        });
    }

    public String getSmcbHandle(UserRuntimeConfig userRuntimeConfig) throws CetpFault {
        List<Card> cards = getCards(userRuntimeConfig, SMC_B);
        if (vsdConfig.isHandlesTestMode()) {
            Optional<Card> cardOpt = cards.stream()
                .filter(c -> vsdConfig.getTestSmcbCardholderName().equals(c.getCardHolderName()))
                .findAny();
            return cardOpt.map(Card::getCardHandle).orElse(cards.getFirst().getCardHandle());
        } else {
            IUserConfigurations userConfigurations = userRuntimeConfig.getUserConfigurations();
            String iccsn = userConfigurations.getIccsn() != null
                ? userConfigurations.getIccsn()
                : vsdConfig.getPrimaryIccsn();
            return cards.stream()
                .filter(c -> iccsn.equals(c.getIccsn()))
                .findAny()
                .map(Card::getCardHandle)
                .orElseThrow(() -> new CetpFault(String.format("Could not get SMC-B card for ICCSN: %s", iccsn)));
        }
    }

    @Override
    public String getSmcbPinStatus(UserRuntimeConfig userRuntimeConfig, String smcbHandle) throws CetpFault {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(userRuntimeConfig.getUserConfigurations());
        GetPinStatus getPinStatus = new GetPinStatus();
        getPinStatus.setContext(servicePorts.getContextType());
        getPinStatus.setCardHandle(smcbHandle);
        getPinStatus.setPinTyp("PIN.SMC");
        try {
            GetPinStatusResponse response = servicePorts.getCardService().getPinStatus(getPinStatus);
            return response.getPinStatus().value();
        } catch (de.gematik.ws.conn.cardservice.wsdl.v8_1.FaultMessage e) {
            throw new CetpFault(e.getMessage());
        }
    }

    public String getKvnr(UserRuntimeConfig userRuntimeConfig, String egkHandle) throws CetpFault {
        List<Card> cards = getCards(userRuntimeConfig, EGK);
        return cards.stream()
            .filter(c -> c.getCardHandle().equals(egkHandle))
            .findAny()
            .map(Card::getKvnr)
            .orElseThrow(() -> new CetpFault(String.format("Could not get KVNR for EGK=%s", egkHandle)));
    }

    public EgkHandle getEgkHandle(UserRuntimeConfig userRuntimeConfig, String insurantId) throws CetpFault {
        List<Card> cards = getCards(userRuntimeConfig, EGK);
        Optional<Card> card = cards.stream().filter(c -> c.getKvnr().equals(insurantId)).findAny();
        Optional<EgkHandle> egkHandleOpt = card.map(c -> new EgkHandle(c.getCardHandle(), c.getCtId(), c.getSlotId()));
        if (vsdConfig.isHandlesTestMode()) {
            if (egkHandleOpt.isPresent()) {
                return egkHandleOpt.get();
            } else {
                Card first = cards.isEmpty() ? null : cards.getFirst();
                if (first != null) {
                    return new EgkHandle(first.getCardHandle(), first.getCtId(), first.getSlotId());
                } else {
                    throw new CetpFault("No eGK card detected. Please check the card connection.");
                }
            }
        } else {
            return egkHandleOpt.orElseThrow(() ->
                new CetpFault("No eGK card detected. Please check the card connection.")
            );
        }
    }

    @Override
    public Pair<Boolean, String> ejectEgkCard(UserRuntimeConfig userRuntimeConfig, EgkHandle egkHandle, String timeout) {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(userRuntimeConfig.getUserConfigurations());
        CardTerminalServicePortType cardTerminalService = servicePorts.getCardTerminalService();
        try {
            Slot slot = new Slot();
            slot.setCtId(egkHandle.ctId());
            slot.setSlotId(egkHandle.slotId());

            EjectCard ejectCard = new EjectCard();
            ContextType contextType = servicePorts.getContextType();
            contextType.setUserId(null);
            ejectCard.setContext(contextType);
            // ejectCard.setCardHandle(egkHandle.cardHandle());
            ejectCard.setSlot(slot);
            ejectCard.setTimeOut(new BigInteger(timeout));

            EjectCardResponse ejectCardResponse = cardTerminalService.ejectCard(ejectCard);
            Status status = ejectCardResponse.getStatus();
            Error error = status.getError();
            if (error != null) {
                throw new CetpFault(error.getTrace().getFirst().getErrorText());
            }
            return Pair.of(true, status.getResult());
        } catch (Exception e) {
            log.error("Eject eGK error", e);
            return Pair.of(false, e.getMessage());
        }
    }

    @Override
    public String requestEgkCard(UserRuntimeConfig userRuntimeConfig, EgkHandle egkHandle, String timeout) {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(userRuntimeConfig.getUserConfigurations());
        CardTerminalServicePortType cardTerminalService = servicePorts.getCardTerminalService();
        try {
            Slot slot = new Slot();
            slot.setCtId(egkHandle.ctId());
            slot.setSlotId(egkHandle.slotId());

            RequestCard requestCard = new RequestCard();
            requestCard.setCardType(CardTypeType.EGK);
            requestCard.setTimeOut(new BigInteger(timeout));
            requestCard.setContext(servicePorts.getContextType());
            requestCard.setSlot(slot);

            RequestCardResponse requestCardResponse = cardTerminalService.requestCard(requestCard);
            return requestCardResponse.getStatus().getResult();
        } catch (Exception e) {
            log.error("Request eGK error", e);
            return e.getMessage();
        }
    }

    @Override
    public SubscriptionResult renewSubscription(UserRuntimeConfig runtimeConfig, String subscriptionId) throws CetpFault {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(runtimeConfig.getUserConfigurations());
        EventServicePortType eventService = servicePorts.getEventServiceSilent();

        Holder<Status> statusHolder = new Holder<>();

        RenewSubscriptions renewSubscriptions = new RenewSubscriptions();
        renewSubscriptions.setContext(servicePorts.getContextType());
        renewSubscriptions.getSubscriptionID().add(subscriptionId);
        try {
            RenewSubscriptionsResponse renewedSubscriptions = eventService.renewSubscriptions(renewSubscriptions);
            SubscriptionRenewal subscriptionRenewal = renewedSubscriptions.getSubscribeRenewals().getSubscriptionRenewal().getFirst();
            return subscriptionResultMapper.toDomain(subscriptionRenewal, statusHolder);
        } catch (FaultMessage faultMessage) {
            throw new CetpFault(faultMessage.getMessage());
        }
    }

    @Override
    public SubscriptionResult subscribe(UserRuntimeConfig runtimeConfig, String cetpHost) throws CetpFault {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(runtimeConfig.getUserConfigurations());
        EventServicePortType eventService = servicePorts.getEventServiceSilent();

        Subscribe subscribe = new Subscribe();
        subscribe.setContext(servicePorts.getContextType());

        SubscriptionType subscriptionType = new SubscriptionType();
        subscriptionType.setEventTo(cetpHost);
        subscriptionType.setTopic(CARD_INSERTED_TOPIC);
        subscribe.setSubscription(subscriptionType);
        try {
            SubscribeResponse subscribeResponse = eventService.subscribe(subscribe);
            Status status = subscribeResponse.getStatus();
            String subscriptionId = subscribeResponse.getSubscriptionID();
            XMLGregorianCalendar terminationTime = subscribeResponse.getTerminationTime();
            return subscriptionResultMapper.toDomain(emptyInput, status, subscriptionId, terminationTime);
        } catch (FaultMessage faultMessage) {
            throw new CetpFault(faultMessage.getMessage());
        }
    }

    @Override
    public CetpStatus unsubscribe(UserRuntimeConfig runtimeConfig, String subscriptionId, String cetpHost, boolean forceCetp) throws CetpFault {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(runtimeConfig.getUserConfigurations());
        EventServicePortType eventService = servicePorts.getEventServiceSilent();
        try {
            Unsubscribe unsubscribe = new Unsubscribe();
            unsubscribe.setContext(servicePorts.getContextType());
            if (forceCetp) {
                unsubscribe.setEventTo(cetpHost);
                UnsubscribeResponse unsubscribeResponse = eventService.unsubscribe(unsubscribe);
                return statusMapper.toDomain(unsubscribeResponse.getStatus());
            } else {
                if (subscriptionId == null || subscriptionId.startsWith(FAILED_PREFIX)) {
                    CetpStatus status = new CetpStatus();
                    status.setResult("Previous subscription is not found");
                    return status;
                }
                unsubscribe.setSubscriptionID(subscriptionId);
                UnsubscribeResponse unsubscribeResponse = eventService.unsubscribe(unsubscribe);
                return statusMapper.toDomain(unsubscribeResponse.getStatus());
            }
        } catch (FaultMessage faultMessage) {
            throw new CetpFault(faultMessage.getMessage());
        }
    }

    /*
        Workplace1 -> CT1,CT2
        Workplace2 -> CT2
        Workplace3 -> CT1,CT2,CT3
     */
    @Override
    public List<Card> getCards(UserRuntimeConfig runtimeConfig, CardType cardType) throws CetpFault {
        GetCardsResponse cardsResponse = getCardsResponse(runtimeConfig, cardType);
        return cardsResponseMapper.toDomain(cardsResponse).getCards();
    }

    public GetCardsResponse getCardsResponse(UserRuntimeConfig runtimeConfig, CardType cardType) throws CetpFault {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(runtimeConfig.getUserConfigurations());
        EventServicePortType eventService = servicePorts.getEventService();
        GetCards getCards = new GetCards();
        getCards.setContext(servicePorts.getContextType());
        getCards.setCardType(cardType == null ? null : cardTypeMapper.toSoap(cardType));
        try {
            return eventService.getCards(getCards);
        } catch (Exception e) {
            throw new CetpFault(e.getMessage());
        }
    }

    @Override
    public List<CardTerminal> getCardTerminals(UserRuntimeConfig runtimeConfig) throws CetpFault {
        GetCardTerminalsResponse cardTerminalsResponse = getCardTerminalsResponse(runtimeConfig);
        return cardTerminalsResponseMapper.toDomain(cardTerminalsResponse).getCardTerminals();
    }

    public GetCardTerminalsResponse getCardTerminalsResponse(UserRuntimeConfig runtimeConfig) throws CetpFault {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(runtimeConfig.getUserConfigurations());
        EventServicePortType eventService = servicePorts.getEventService();
        GetCardTerminals getCardTerminals = new GetCardTerminals();
        getCardTerminals.setContext(servicePorts.getContextType());
        try {
            return eventService.getCardTerminals(getCardTerminals);
        } catch (Exception e) {
            throw new CetpFault(e.getMessage());
        }
    }

    /**
     * CertificateService#ReadCardCertificate as is: the given certificate references and crypt type,
     * no PIN verification and no fallback to RSA.
     */
    public ReadCardCertificateResponse readCardCertificate(
        UserRuntimeConfig runtimeConfig,
        String cardHandle,
        List<CertRefEnum> certRefs,
        CryptType crypt
    ) throws CetpFault {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(runtimeConfig.getUserConfigurations());
        ReadCardCertificate request = prepareReadCardCertificateRequest(servicePorts.getContextType(), cardHandle, certRefs.getFirst());
        request.getCertRefList().getCertRef().addAll(certRefs.subList(1, certRefs.size()));
        request.setCrypt(crypt);
        try {
            return servicePorts.getCertificateService().readCardCertificate(request);
        } catch (de.gematik.ws.conn.certificateservice.wsdl.v6_0.FaultMessage e) {
            throw new CetpFault(e.getMessage());
        }
    }

    /** Card terminal operations are not bound to a user session; the Konnektor rejects an unknown UserId. */
    private static ContextType contextWithoutUser(ContextType context) {
        ContextType copy = new ContextType();
        copy.setMandantId(context.getMandantId());
        copy.setClientSystemId(context.getClientSystemId());
        copy.setWorkplaceId(context.getWorkplaceId());
        return copy;
    }

    /** CardTerminalService#EjectCard 1:1, by slot or card handle. */
    public EjectCardResponse ejectCard(
        UserRuntimeConfig runtimeConfig, String ctId, BigInteger slotId, String cardHandle, BigInteger timeOut
    ) throws CetpFault {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(runtimeConfig.getUserConfigurations());
        EjectCard request = new EjectCard();
        request.setContext(contextWithoutUser(servicePorts.getContextType()));
        if (cardHandle != null) {
            request.setCardHandle(cardHandle);
        } else {
            Slot slot = new Slot();
            slot.setCtId(ctId);
            slot.setSlotId(slotId);
            request.setSlot(slot);
        }
        request.setTimeOut(timeOut);
        try {
            return servicePorts.getCardTerminalService().ejectCard(request);
        } catch (Exception e) {
            throw new CetpFault(e.getMessage());
        }
    }

    /** CardTerminalService#RequestCard 1:1. */
    public RequestCardResponse requestCard(
        UserRuntimeConfig runtimeConfig, String ctId, BigInteger slotId, CardTypeType cardType, String displayMsg, BigInteger timeOut
    ) throws CetpFault {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(runtimeConfig.getUserConfigurations());
        Slot slot = new Slot();
        slot.setCtId(ctId);
        slot.setSlotId(slotId);
        RequestCard request = new RequestCard();
        request.setContext(contextWithoutUser(servicePorts.getContextType()));
        request.setSlot(slot);
        request.setCardType(cardType);
        request.setDisplayMsg(displayMsg);
        request.setTimeOut(timeOut);
        try {
            return servicePorts.getCardTerminalService().requestCard(request);
        } catch (Exception e) {
            throw new CetpFault(e.getMessage());
        }
    }

    /** SignatureService#GetJobNumber 1:1. */
    public GetJobNumberResponse getJobNumber(UserRuntimeConfig runtimeConfig) throws CetpFault {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(runtimeConfig.getUserConfigurations());
        GetJobNumber request = new GetJobNumber();
        request.setContext(servicePorts.getContextType());
        try {
            return servicePorts.getSignatureService().getJobNumber(request);
        } catch (Exception e) {
            throw new CetpFault(e.getMessage());
        }
    }

    /**
     * SignatureService#SignDocument 1:1 for one document. The Konnektor requires a JobNumber;
     * when none is given, one is fetched with GetJobNumber.
     */
    public SignDocumentResponse signDocument(
        UserRuntimeConfig runtimeConfig,
        String cardHandle,
        String crypt,
        String tvMode,
        String jobNumber,
        String signatureType,
        Boolean includeEContent,
        String shortText,
        String mimeType,
        byte[] document
    ) throws CetpFault {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(runtimeConfig.getUserConfigurations());

        Base64Data base64Data = new Base64Data();
        base64Data.setMimeType(mimeType);
        base64Data.setValue(document);
        de.gematik.ws.conn.signatureservice.v7.DocumentType documentType = new de.gematik.ws.conn.signatureservice.v7.DocumentType();
        documentType.setBase64Data(base64Data);
        documentType.setShortText(shortText);

        SignRequest.OptionalInputs optionalInputs = new SignRequest.OptionalInputs();
        optionalInputs.setSignatureType(signatureType);
        optionalInputs.setIncludeEContent(includeEContent);

        SignRequest signRequest = new SignRequest();
        signRequest.setRequestID(UUID.randomUUID().toString());
        signRequest.setDocument(documentType);
        signRequest.setOptionalInputs(optionalInputs);
        signRequest.setIncludeRevocationInfo(true);

        SignDocument request = new SignDocument();
        request.setCardHandle(cardHandle);
        request.setCrypt(crypt);
        request.setContext(servicePorts.getContextType());
        request.setTvMode(tvMode);
        request.setJobNumber(jobNumber != null ? jobNumber : getJobNumber(runtimeConfig).getJobNumber());
        request.getSignRequest().add(signRequest);
        try {
            return servicePorts.getSignatureService().signDocument(request);
        } catch (Exception e) {
            throw new CetpFault(e.getMessage());
        }
    }

    @Override
    public X509Certificate getHbaX509Certificate(UserRuntimeConfig runtimeConfig, String hbaHandle) throws CetpFault {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(runtimeConfig.getUserConfigurations());
        ReadCardCertificate readCardCertificateRequest = prepareReadCardCertificateRequest(
            servicePorts.getContextType(),
            hbaHandle,
            C_QES
        );

        CertificateServicePortType certificateService = servicePorts.getCertificateService();
        try {
            ReadCardCertificateResponse certificateResponse = certificateService.readCardCertificate(readCardCertificateRequest);
            return getCertificateFromAsn1DERCertBytes(certificateResponse);
        } catch (de.gematik.ws.conn.certificateservice.wsdl.v6_0.FaultMessage e) {
            throw new CetpFault(e.getMessage());
        }
    }

    private ReadCardCertificate prepareReadCardCertificateRequest(
        ContextType contextType,
        String cardHandle,
        CertRefEnum certRef
    ) {
        ReadCardCertificate readCardCertificateRequest = new ReadCardCertificate();
        ReadCardCertificate.CertRefList certRefList = new ReadCardCertificate.CertRefList();
        certRefList.getCertRef().add(certRef);
        readCardCertificateRequest.setCertRefList(certRefList);
        readCardCertificateRequest.setCardHandle(cardHandle);
        contextType.setUserId(UUID.randomUUID().toString());
        readCardCertificateRequest.setContext(contextType);
        readCardCertificateRequest.setCrypt(ECC);
        return readCardCertificateRequest;
    }

    @Override
    public CertificateInfo getSmcbX509Certificate(UserRuntimeConfig runtimeConfig, String smcbHandle) {
        IKonnektorAPI servicePorts = multiKonnektorService.getServicePorts(runtimeConfig.getUserConfigurations());
        return getSmcbX509Certificate(servicePorts, smcbHandle);
    }

    private CertificateInfo getSmcbX509Certificate(IKonnektorAPI servicePorts, String smcbHandle) {
        Pair<ReadCardCertificateResponse, Boolean> pair = getReadCardCertificateResponse(servicePorts, smcbHandle);
        if (pair == null) {
            throw new RuntimeException("Could not read card certificate");
        }
        X509Certificate certBytes = getCertificateFromAsn1DERCertBytes(pair.getKey());
        Boolean signatureChanged = pair.getValue();
        return signatureChanged
            ? CertificateInfo.createRfc3447Info(certBytes)
            : CertificateInfo.create03111ECDSAInfo(certBytes);
    }

    private Pair<ReadCardCertificateResponse, Boolean> getReadCardCertificateResponse(
        IKonnektorAPI servicePorts,
        String smcbHandle
    ) {
        // A_20666-02 - Auslesen des Authentisierungszertifikates
        ReadCardCertificate readCardCertificateRequest = prepareReadCardCertificateRequest(
            servicePorts.getContextType(),
            smcbHandle,
            C_AUT
        );

        CertificateServicePortType certificateService = servicePorts.getCertificateService();
        try {
            return Pair.of(certificateService.readCardCertificate(readCardCertificateRequest), false);
        } catch (de.gematik.ws.conn.certificateservice.wsdl.v6_0.FaultMessage e) {
            // Zugriffsbedingungen nicht erfüllt
            boolean code4085 = e.getFaultInfo().getTrace().stream().anyMatch(t ->
                t.getCode().equals(BigInteger.valueOf(4085L))
            );
            if (code4085) {
                try {
                    verifyPin(servicePorts, smcbHandle);
                    // try again
                    getReadCardCertificateResponse(servicePorts, smcbHandle);
                } catch (de.gematik.ws.conn.cardservice.wsdl.v8_1.FaultMessage e2) {
                    throw new RuntimeException("Could not verify pin", e2);
                }
            } else {
                try {
                    readCardCertificateRequest.setCrypt(RSA);
                    ReadCardCertificateResponse response = certificateService.readCardCertificate(readCardCertificateRequest);

                    return Pair.of(response, true);
                } catch (de.gematik.ws.conn.certificateservice.wsdl.v6_0.FaultMessage e1) {
                    throw new RuntimeException("Could not external authenticate", e1);
                }
            }
        }
        return null;
    }

    private void verifyPin(IKonnektorAPI servicePorts, String smcbHandle) throws de.gematik.ws.conn.cardservice.wsdl.v8_1.FaultMessage {
        VerifyPin verifyPin = new VerifyPin();
        verifyPin.setContext(servicePorts.getContextType());
        verifyPin.setCardHandle(smcbHandle);
        verifyPin.setPinTyp("PIN.SMC");
        servicePorts.getCardService().verifyPin(verifyPin);
    }

    private static X509Certificate getCertificateFromAsn1DERCertBytes(ReadCardCertificateResponse certificateResponse) {
        byte[] x509Certificate = certificateResponse
            .getX509DataInfoList()
            .getX509DataInfo()
            .getFirst()
            .getX509Data()
            .getX509Certificate();

        try (InputStream in = new ByteArrayInputStream(x509Certificate)) {
            CertificateFactory certFactory = CertificateFactory.getInstance("X.509", BOUNCY_CASTLE_PROVIDER);
            return (X509Certificate) certFactory.generateCertificate(in);
        } catch (IOException | CertificateException e) {
            throw new RuntimeException(e);
        }
    }
}