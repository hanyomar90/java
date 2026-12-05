package com.bank.trade.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "customer_account")
public class CustomerAccount extends PanacheEntityBase {
    @Id @Column(name = "account_no") public String accountNo;
    @Column(name = "customer_name") public String customerName;
    public String cif;
    @Column(name = "branch_code") public String branchCode;
    public String currency;
    public BigDecimal balance;
    @Column(name = "held_amount") public BigDecimal heldAmount;
    @Column(name = "account_status") public String accountStatus;

    public BigDecimal available() { return balance.subtract(heldAmount); }
}
