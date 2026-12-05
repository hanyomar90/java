package com.bank.trade.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "fx_deal")
public class FxDeal extends PanacheEntityBase {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    public String reference;
    @Column(name = "request_id") public Long requestId;
    @Column(name = "branch_code") public String branchCode;
    @Column(name = "customer_name") public String customerName;
    @Column(name = "sell_currency") public String sellCurrency;
    @Column(name = "buy_currency") public String buyCurrency;
    @Column(name = "buy_amount") public BigDecimal buyAmount;
    @Column(name = "indicative_rate") public BigDecimal indicativeRate;
    @Column(name = "interbank_rate") public BigDecimal interbankRate;
    @Column(name = "margin_bps") public Integer marginBps;
    @Column(name = "customer_rate") public BigDecimal customerRate;
    @Column(name = "sell_amount") public BigDecimal sellAmount;
    @Enumerated(EnumType.STRING) @Column(name = "deal_status") public Enums.DealStatus status;
    @Column(name = "requested_at") public Instant requestedAt;
    @Column(name = "priced_by") public String pricedBy;
    @Column(name = "priced_at") public Instant pricedAt;
    @Column(name = "valid_until") public Instant validUntil;
    @Column(name = "decided_by") public String decidedBy;
    @Column(name = "decided_at") public Instant decidedAt;
    @Column(name = "deal_comment") public String comment;
}
