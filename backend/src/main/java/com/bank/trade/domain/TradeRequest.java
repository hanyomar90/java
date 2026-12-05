package com.bank.trade.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "trade_request")
public class TradeRequest extends PanacheEntityBase {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    public String reference;
    @Enumerated(EnumType.STRING) public Enums.Product product;
    @Column(name = "event_type") public String eventType;
    public String direction;
    @Enumerated(EnumType.STRING) public Enums.Status status;
    @Column(name = "branch_code") public String branchCode;
    @Column(name = "txn_type") public String txnType;
    @Column(name = "customer_name") public String customerName;
    @Column(name = "customer_cif") public String customerCif;
    @Column(name = "debit_account") public String debitAccount;
    @Column(name = "account_currency") public String accountCurrency;
    @Column(name = "cpty_name") public String counterpartyName;
    @Column(name = "cpty_country") public String counterpartyCountry;
    @Column(name = "cpty_account") public String counterpartyAccount;
    @Column(name = "cpty_bank_bic") public String counterpartyBankBic;
    @Column(name = "cpty_bank_name") public String counterpartyBankName;
    public BigDecimal amount;
    public String currency;
    @Enumerated(EnumType.STRING) public Enums.Route route;
    @Column(name = "route_reason") public String routeReason;
    @Column(name = "message_type") public String messageType;
    @Column(name = "fee_amount") public BigDecimal feeAmount;
    @Column(name = "fee_currency") public String feeCurrency;
    @Column(name = "hold_amount") public BigDecimal holdAmount;
    @Column(name = "screening_status") public String screeningStatus;
    @Column(name = "screening_engine") public String screeningEngine;
    @Column(name = "screening_note") public String screeningNote;
    @Column(name = "screened_at") public Instant screenedAt;
    @Column(name = "integrity_hash") public String integrityHash;
    @Column(name = "fx_rate") public BigDecimal fxRate;
    @Column(name = "fx_source") public String fxSource;
    @Column(name = "debit_amount") public BigDecimal debitAmount;
    @Column(name = "end_to_end_id") public String endToEndId;
    public String uetr;
    @Column(name = "network_ref") public String networkRef;
    @JdbcTypeCode(SqlTypes.LONG32VARCHAR) public String details;
    @Column(name = "created_by") public String createdBy;
    @Column(name = "created_at") public Instant createdAt;
    @Column(name = "updated_at") public Instant updatedAt;
    @Column(name = "submitted_at") public Instant submittedAt;
    @Version @Column(name = "row_version") public int rowVersion;

    public boolean isOutward() { return "OUTWARD".equals(direction); }
}
