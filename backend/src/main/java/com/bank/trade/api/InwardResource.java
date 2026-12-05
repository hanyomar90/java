package com.bank.trade.api;

import com.bank.trade.domain.TradeRequest;
import com.bank.trade.service.WorkflowService;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import java.util.Map;

@Path("/api/inward")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class InwardResource {
    @Inject WorkflowService workflow;

    /** Demo tool: plays an inward pacs.008 arriving from the PAPSS middleware or SWIFT. */
    @POST @Path("/simulate")
    public Map<String, Object> simulate(WorkflowService.InwardInput in) {
        TradeRequest r = workflow.receiveInward(in);
        return Map.of("id", r.id, "reference", r.reference, "status", r.status);
    }
}
