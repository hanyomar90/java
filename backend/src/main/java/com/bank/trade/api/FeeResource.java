package com.bank.trade.api;

import com.bank.trade.domain.Enums.Product;
import com.bank.trade.domain.Enums.Route;
import com.bank.trade.domain.FeeSchedule;
import com.bank.trade.service.FeeService;
import io.quarkus.panache.common.Sort;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import java.math.BigDecimal;
import java.util.List;

@Path("/api/fees")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class FeeResource {
    @Inject FeeService fees;

    public record DecisionInput(String comment) {}

    @GET
    public List<FeeSchedule> list() {
        return FeeSchedule.listAll(Sort.ascending("product", "route").and("id", Sort.Direction.Descending));
    }

    @GET @Path("/quote")
    public FeeService.Fee quote(@QueryParam("product") Product product, @QueryParam("route") Route route,
                                @QueryParam("amount") BigDecimal amount, @QueryParam("currency") String currency) {
        return fees.quote(product, route, amount, currency);
    }

    @POST @Path("/proposals")
    public FeeSchedule propose(FeeService.Proposal p) { return fees.propose(p); }

    @POST @Path("/{id}/approve")
    public FeeSchedule approve(@PathParam("id") long id, DecisionInput in) { return fees.decide(id, true, in == null ? null : in.comment()); }

    @POST @Path("/{id}/reject")
    public FeeSchedule reject(@PathParam("id") long id, DecisionInput in) { return fees.decide(id, false, in == null ? null : in.comment()); }
}
