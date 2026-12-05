package com.bank.trade.api;

import com.bank.trade.adapter.MarketRates;
import com.bank.trade.domain.BankDirectory;
import com.bank.trade.domain.CustomerAccount;
import com.bank.trade.domain.Enums.*;
import com.bank.trade.domain.FeeSchedule;
import com.bank.trade.domain.FxDeal;
import com.bank.trade.domain.TradeRequest;
import com.bank.trade.domain.WorkflowAction;
import com.bank.trade.security.CurrentUser;
import com.bank.trade.service.WorkflowService;
import io.quarkus.panache.common.Sort;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import java.util.*;

@Path("/api")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class ReferenceResource {
    @Inject CurrentUser user;
    @Inject MarketRates rates;
    @Inject WorkflowService workflow;

    @GET @Path("/reference/banks")
    public List<BankDirectory> banks() { return BankDirectory.listAll(Sort.ascending("region", "bankName")); }

    @GET @Path("/reference/accounts")
    public List<CustomerAccount> accounts() {
        if (user.branchCode() != null) return CustomerAccount.list("branchCode", Sort.ascending("customerName", "currency"), user.branchCode());
        return CustomerAccount.listAll(Sort.ascending("customerName", "currency"));
    }

    @GET @Path("/reference/routing")
    public Map<String, Object> routing() {
        return Map.of(
                "papssCurrencies", new TreeSet<>(MarketRates.PAPSS_CURRENCIES),
                "currencies", rates.currencies(),
                "ratesPerUsd", rates.table(),
                "rules", List.of(
                        "LC issuance goes by SWIFT MT700, LG issuance by SWIFT MT760, and a D/A collection acceptance by SWIFT MT412.",
                        "A payment goes by PAPSS (pacs.008) when the other bank is a PAPSS participant in Africa and the currency is an African local currency settled on PAPSS.",
                        "Every other payment goes by SWIFT (pacs.008, ISO 20022).",
                        "If PAPSS is unavailable, the payment waits. It never moves to SWIFT on its own."));
    }

    /** Dashboard: counts and the items waiting for the signed-in user. */
    @GET @Path("/dashboard")
    public Map<String, Object> dashboard() {
        Map<String, Object> out = new LinkedHashMap<>();
        List<TradeRequest> visible = user.isBranchUser() && user.branchCode() != null
                ? TradeRequest.list("branchCode", user.branchCode()) : TradeRequest.listAll();
        Map<String, Long> byStatus = new TreeMap<>();
        visible.forEach(r -> byStatus.merge(r.status.name(), 1L, Long::sum));
        out.put("countsByStatus", byStatus);

        List<Map<String, Object>> queue = new ArrayList<>();
        for (TradeRequest r : visible) {
            var actions = workflow.allowedActions(r);
            if (!actions.isEmpty()) {
                queue.add(Map.of("kind", "REQUEST", "id", r.id, "summary", Views.RequestSummary.of(r),
                        "nextStep", actions.get(0).label()));
            }
        }
        if (user.has(Role.CM_MAKER)) {
            FxDeal.<FxDeal>list("status", DealStatus.REQUESTED).forEach(d -> queue.add(dealItem(d, "Price this deal")));
        }
        if (user.has(Role.CM_CHECKER)) {
            FxDeal.<FxDeal>list("status", DealStatus.PRICED).stream().filter(d -> !user.username().equals(d.pricedBy))
                    .forEach(d -> queue.add(dealItem(d, "Approve and book")));
        }
        if (user.has(Role.FEES_CHECKER)) {
            FeeSchedule.<FeeSchedule>list("status", FeeStatus.PENDING_APPROVAL).stream().filter(f -> !user.username().equals(f.proposedBy))
                    .forEach(f -> queue.add(Map.of("kind", "FEE", "id", f.id, "nextStep", "Approve fee change",
                            "summary", Map.of("product", f.product, "route", f.route, "proposedBy", f.proposedBy, "changeReason", f.changeReason == null ? "" : f.changeReason))));
        }
        out.put("queue", queue);
        out.put("recent", visible.stream().sorted(Comparator.comparing((TradeRequest r) -> r.updatedAt).reversed()).limit(8)
                .map(Views.RequestSummary::of).toList());
        long myActionsToday = WorkflowAction.count("actor = ?1 and createdAt > ?2", user.username(),
                java.time.LocalDate.now().atStartOfDay(java.time.ZoneOffset.UTC).toInstant());
        out.put("myActionsToday", myActionsToday);
        return out;
    }

    private Map<String, Object> dealItem(FxDeal d, String step) {
        TradeRequest r = TradeRequest.findById(d.requestId);
        return Map.of("kind", "DEAL", "id", d.id, "nextStep", step, "summary", Views.DealView.of(d, r));
    }
}
