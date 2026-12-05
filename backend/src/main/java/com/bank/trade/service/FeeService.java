package com.bank.trade.service;

import com.bank.trade.adapter.MarketRates;
import com.bank.trade.api.BusinessException;
import com.bank.trade.domain.Enums.FeeStatus;
import com.bank.trade.domain.Enums.Product;
import com.bank.trade.domain.Enums.Route;
import com.bank.trade.domain.FeeSchedule;
import com.bank.trade.security.CurrentUser;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;

/** Functional spec section 6. */
@ApplicationScoped
public class FeeService {
    @Inject MarketRates rates;
    @Inject CurrentUser user;

    public record Fee(BigDecimal amount, String currency, Long scheduleId, String basis) {}

    public Fee quote(Product product, Route route, BigDecimal amount, String currency) {
        FeeSchedule s = FeeSchedule.<FeeSchedule>find("product = ?1 and route = ?2 and status = ?3", product, route, FeeStatus.ACTIVE)
                .firstResultOptional()
                .or(() -> FeeSchedule.<FeeSchedule>find("product = ?1 and route = ?2 and status = ?3", product, Route.NONE, FeeStatus.ACTIVE).firstResultOptional())
                .orElse(null);
        if (s == null || amount == null) return new Fee(BigDecimal.ZERO, "EGP", null, "No fee schedule for this product and route.");
        BigDecimal base = rates.convert(amount, currency, s.feeCurrency);
        BigDecimal pct = base.multiply(s.percentage);
        if (s.maxAmount.signum() > 0) pct = pct.min(s.maxAmount);
        pct = pct.max(s.minAmount);
        BigDecimal fee = pct.add(s.fixedAmount).setScale(2, RoundingMode.HALF_UP);
        String basis = s.percentage.multiply(BigDecimal.valueOf(100)).stripTrailingZeros().toPlainString() + "% (min "
                + s.minAmount.stripTrailingZeros().toPlainString() + ", max " + s.maxAmount.stripTrailingZeros().toPlainString()
                + ") + " + s.fixedAmount.stripTrailingZeros().toPlainString() + " " + s.feeCurrency + " fixed";
        return new Fee(fee, s.feeCurrency, s.id, basis);
    }

    public record Proposal(Long replacesId, Product product, Route route, String feeCurrency, BigDecimal fixedAmount,
                           BigDecimal percentage, BigDecimal minAmount, BigDecimal maxAmount, String changeReason) {}

    @Transactional
    public FeeSchedule propose(Proposal p) {
        user.roles();
        if (!user.has(com.bank.trade.domain.Enums.Role.FEES_MAKER)) throw new BusinessException(403, "Only a fees maker can propose fee changes.");
        if (p.product() == null || p.route() == null) throw new BusinessException(400, "Choose a product and a route.");
        if (p.changeReason() == null || p.changeReason().isBlank()) throw new BusinessException(400, "Give a reason for the change.");
        if (p.minAmount() != null && p.maxAmount() != null && p.maxAmount().signum() > 0 && p.minAmount().compareTo(p.maxAmount()) > 0) {
            throw new BusinessException(400, "The minimum fee cannot be higher than the maximum.");
        }
        if (FeeSchedule.count("product = ?1 and route = ?2 and status = ?3", p.product(), p.route(), FeeStatus.PENDING_APPROVAL) > 0) {
            throw new BusinessException("There is already a pending change for this product and route.");
        }
        FeeSchedule f = new FeeSchedule();
        f.product = p.product();
        f.route = p.route();
        f.feeCurrency = p.feeCurrency() == null ? "EGP" : p.feeCurrency();
        f.fixedAmount = nz(p.fixedAmount());
        f.percentage = nz(p.percentage());
        f.minAmount = nz(p.minAmount());
        f.maxAmount = nz(p.maxAmount());
        f.replacesId = p.replacesId();
        f.changeReason = p.changeReason();
        f.status = FeeStatus.PENDING_APPROVAL;
        f.proposedBy = user.username();
        f.proposedAt = Instant.now();
        f.persist();
        return f;
    }

    @Transactional
    public FeeSchedule decide(long id, boolean approve, String comment) {
        if (!user.has(com.bank.trade.domain.Enums.Role.FEES_CHECKER)) throw new BusinessException(403, "Only a fees checker can approve fee changes.");
        FeeSchedule f = FeeSchedule.findById(id);
        if (f == null || f.status != FeeStatus.PENDING_APPROVAL) throw new BusinessException("This change is no longer waiting for approval.");
        if (user.username().equals(f.proposedBy)) throw new BusinessException("You proposed this change, so another fees checker must approve it.");
        if (!approve && (comment == null || comment.isBlank())) throw new BusinessException(400, "Give a reason for rejecting the change.");
        f.decidedBy = user.username();
        f.decidedAt = Instant.now();
        f.decisionComment = comment;
        if (approve) {
            List<FeeSchedule> active = FeeSchedule.list("product = ?1 and route = ?2 and status = ?3", f.product, f.route, FeeStatus.ACTIVE);
            active.forEach(a -> a.status = FeeStatus.INACTIVE);
            f.status = FeeStatus.ACTIVE;
        } else {
            f.status = FeeStatus.REJECTED;
        }
        return f;
    }

    private static BigDecimal nz(BigDecimal b) { return b == null ? BigDecimal.ZERO : b; }
}
