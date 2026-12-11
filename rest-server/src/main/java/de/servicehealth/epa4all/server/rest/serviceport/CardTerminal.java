package de.servicehealth.epa4all.server.rest.serviceport;

import de.gematik.ws.conn.cardservicecommon.v2.CardTypeType;
import de.gematik.ws.conn.cardterminalservice.v1.EjectCardResponse;
import de.gematik.ws.conn.cardterminalservice.v1.RequestCardResponse;
import de.servicehealth.epa4all.server.cetp.KonnektorClient;
import de.servicehealth.epa4all.server.rest.AbstractResource;
import jakarta.enterprise.context.RequestScoped;
import jakarta.inject.Inject;
import jakarta.validation.constraints.NotBlank;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponses;

import java.math.BigInteger;

import static de.servicehealth.vau.VauClient.X_KONNEKTOR;
import static jakarta.ws.rs.core.MediaType.APPLICATION_XML;

/**
 * CardTerminalService of the Konnektor, one REST path per operation:
 * CardTerminalService#EjectCard -> cardterminal/ejectcard,
 * CardTerminalService#RequestCard -> cardterminal/requestcard.
 */
@SuppressWarnings("unused")
@RequestScoped
@Path("cardterminal")
public class CardTerminal extends AbstractResource {

    @Inject
    KonnektorClient konnektorClient;

    @APIResponses({
        @APIResponse(responseCode = "200", description = "Konnektor EjectCardResponse"),
        @APIResponse(responseCode = "500", description = "Internal server error")
    })
    @POST
    @Produces(APPLICATION_XML)
    @Path("ejectcard")
    @Operation(summary = "Eject a card by slot or card handle (CardTerminalService#EjectCard)")
    public EjectCardResponse ejectCard(
        @Parameter(name = X_KONNEKTOR, description = "IP of the target Konnektor (can be skipped for single-tenancy)")
        @QueryParam(X_KONNEKTOR) String konnektor,
        @Parameter(name = "ctId", description = "CtId from event/cards, together with slotId")
        @QueryParam("ctId") String ctId,
        @Parameter(name = "slotId", description = "SlotId from event/cards")
        @QueryParam("slotId") BigInteger slotId,
        @Parameter(name = "cardHandle", description = "CardHandle instead of ctId and slotId")
        @QueryParam("cardHandle") String cardHandle,
        @Parameter(name = "timeOut", description = "Seconds to wait for the card to be removed")
        @QueryParam("timeOut") BigInteger timeOut
    ) throws Exception {
        return konnektorClient.ejectCard(userRuntimeConfig, ctId, slotId, cardHandle, timeOut);
    }

    @APIResponses({
        @APIResponse(responseCode = "200", description = "Konnektor RequestCardResponse"),
        @APIResponse(responseCode = "500", description = "Internal server error")
    })
    @POST
    @Produces(APPLICATION_XML)
    @Path("requestcard")
    @Operation(summary = "Ask for a card to be inserted into a slot (CardTerminalService#RequestCard)")
    public RequestCardResponse requestCard(
        @Parameter(name = X_KONNEKTOR, description = "IP of the target Konnektor (can be skipped for single-tenancy)")
        @QueryParam(X_KONNEKTOR) String konnektor,
        @Parameter(name = "ctId", description = "CtId from event/cardterminals", required = true)
        @NotBlank @QueryParam("ctId") String ctId,
        @Parameter(name = "slotId", description = "Slot to insert the card into")
        @QueryParam("slotId") BigInteger slotId,
        @Parameter(name = "cardType", description = "EGK, HBA, SMC-B, ...", example = "EGK")
        @QueryParam("cardType") String cardType,
        @Parameter(name = "displayMsg", description = "Text shown on the card terminal")
        @QueryParam("displayMsg") String displayMsg,
        @Parameter(name = "timeOut", description = "Seconds to wait for the card")
        @QueryParam("timeOut") BigInteger timeOut
    ) throws Exception {
        CardTypeType type = cardType == null || cardType.isBlank() ? null : CardTypeType.fromValue(cardType);
        return konnektorClient.requestCard(userRuntimeConfig, ctId, slotId, type, displayMsg, timeOut);
    }
}
