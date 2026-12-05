package com.bank.trade.api;

import com.bank.trade.api.Views.DealView;
import com.bank.trade.domain.Enums.DealStatus;
import com.bank.trade.domain.FxDeal;
import com.bank.trade.domain.TradeRequest;
import com.bank.trade.service.WorkflowService;
import io.quarkus.panache.common.Sort;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;

@Path("/api/fx/deals")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class FxResource {
    @Inject WorkflowService workflow;

    public record PriceInput(BigDecimal interbankRate, Integer marginBps) {}
    public record DecisionInput(String comment) {}

    @GET
    public List<DealView> list(@QueryParam("status") String status) {
        List<FxDeal> deals = status == null || status.isBlank()
                ? FxDeal.listAll(Sort.descending("id"))
                : FxDeal.list("status in ?1", Sort.descending("id"), Arrays.stream(status.split(",")).map(DealStatus::valueOf).toList());
        return deals.stream().map(d -> DealView.of(d, TradeRequest.findById(d.requestId))).toList();
    }

    @POST @Path("/{id}/price")
    public DealView price(@PathParam("id") long id, PriceInput in) {
        FxDeal d = workflow.price(id, in.interbankRate(), in.marginBps());
        return DealView.of(d, TradeRequest.findById(d.requestId));
    }

    @POST @Path("/{id}/approve")
    public DealView approve(@PathParam("id") long id, DecisionInput in) {
        FxDeal d = workflow.decideDeal(id, true, in == null ? null : in.comment());
        return DealView.of(d, TradeRequest.findById(d.requestId));
    }

    @POST @Path("/{id}/reject")
    public DealView reject(@PathParam("id") long id, DecisionInput in) {
        FxDeal d = workflow.decideDeal(id, false, in == null ? null : in.comment());
        return DealView.of(d, TradeRequest.findById(d.requestId));
    }
}
