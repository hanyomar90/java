package com.bank.trade.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "fee_schedule")
public class FeeSchedule extends PanacheEntityBase {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    @Enumerated(EnumType.STRING) public Enums.Product product;
    @Enumerated(EnumType.STRING) public Enums.Route route;
    @Column(name = "fee_currency") public String feeCurrency;
    @Column(name = "fixed_amount") public BigDecimal fixedAmount;
    public BigDecimal percentage;
    @Column(name = "min_amount") public BigDecimal minAmount;
    @Column(name = "max_amount") public BigDecimal maxAmount;
    @Enumerated(EnumType.STRING) @Column(name = "fee_status") public Enums.FeeStatus status;
    @Column(name = "replaces_id") public Long replacesId;
    @Column(name = "change_reason") public String changeReason;
    @Column(name = "proposed_by") public String proposedBy;
    @Column(name = "proposed_at") public Instant proposedAt;
    @Column(name = "decided_by") public String decidedBy;
    @Column(name = "decided_at") public Instant decidedAt;
    @Column(name = "decision_comment") public String decisionComment;
}
