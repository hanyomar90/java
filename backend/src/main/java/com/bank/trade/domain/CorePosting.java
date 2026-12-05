package com.bank.trade.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "core_posting")
public class CorePosting extends PanacheEntityBase {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    @Column(name = "request_id") public Long requestId;
    public String operation;
    @Column(name = "idempotency_key") public String idempotencyKey;
    @Column(name = "account_no") public String accountNo;
    public BigDecimal amount;
    public String currency;
    @Column(name = "core_ref") public String coreRef;
    @Column(name = "posting_status") public String postingStatus;
    @Column(name = "created_at") public Instant createdAt;
}
