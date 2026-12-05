package com.bank.trade.api;

import com.bank.trade.domain.*;
import com.bank.trade.domain.Enums.*;
import java.math.BigDecimal;
import java.time.Instant;

/** JSON shapes returned to the portal. */
public final class Views {
    private Views() {}

    public record RequestSummary(Long id, String reference, Product product, String eventType, String direction, Status status,
                                 String branchCode, String customerName, String counterpartyName, String counterpartyBankName,
                                 BigDecimal amount, String currency, Route route, String messageType, String createdBy,
                                 Instant createdAt, Instant updatedAt) {
        public static RequestSummary of(TradeRequest r) {
            return new RequestSummary(r.id, r.reference, r.product, r.eventType, r.direction, r.status, r.branchCode, r.customerName,
                    r.counterpartyName, r.counterpartyBankName, r.amount, r.currency, r.route, r.messageType, r.createdBy, r.createdAt, r.updatedAt);
        }
    }

    public record ActionView(Long id, String actor, String actorRole, String actionCode, String fromStatus, String toStatus,
                             String comment, Instant createdAt) {
        public static ActionView of(WorkflowAction a) {
            return new ActionView(a.id, a.actor, a.actorRole, a.actionCode, a.fromStatus, a.toStatus, a.comment, a.createdAt);
        }
    }

    public record MessageView(Long id, String rail, String messageType, String direction, String payload, String status, Instant createdAt) {
        public static MessageView of(RailMessage m) {
            return new MessageView(m.id, m.rail, m.messageType, m.direction, m.payload, m.msgStatus, m.createdAt);
        }
    }

    public record DocumentView(Long id, String fileName, String contentType, long sizeBytes, String uploadedBy, Instant uploadedAt) {
        public static DocumentView of(DocumentRef d) {
            return new DocumentView(d.id, d.fileName, d.contentType, d.sizeBytes, d.uploadedBy, d.uploadedAt);
        }
    }

    public record PostingView(String operation, String accountNo, BigDecimal amount, String currency, String coreRef, Instant createdAt) {
        public static PostingView of(CorePosting p) {
            return new PostingView(p.operation, p.accountNo, p.amount, p.currency, p.coreRef, p.createdAt);
        }
    }

    public record DealView(Long id, String reference, Long requestId, String requestReference, Product product, String branchCode,
                           String customerName, String sellCurrency, String buyCurrency, BigDecimal buyAmount, BigDecimal indicativeRate,
                           BigDecimal interbankRate, Integer marginBps, BigDecimal customerRate, BigDecimal sellAmount, DealStatus status,
                           Instant requestedAt, String pricedBy, Instant pricedAt, Instant validUntil, String decidedBy, Instant decidedAt,
                           String comment, boolean expired) {
        public static DealView of(FxDeal d, TradeRequest r) {
            boolean expired = d.status == DealStatus.PRICED && d.validUntil != null && d.validUntil.isBefore(Instant.now());
            return new DealView(d.id, d.reference, d.requestId, r == null ? null : r.reference, r == null ? null : r.product, d.branchCode,
                    d.customerName, d.sellCurrency, d.buyCurrency, d.buyAmount, d.indicativeRate, d.interbankRate, d.marginBps,
                    d.customerRate, d.sellAmount, d.status, d.requestedAt, d.pricedBy, d.pricedAt, d.validUntil, d.decidedBy,
                    d.decidedAt, d.comment, expired);
        }
    }
}
