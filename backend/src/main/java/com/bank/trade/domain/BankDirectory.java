package com.bank.trade.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;

@Entity
@Table(name = "bank_directory")
public class BankDirectory extends PanacheEntityBase {
    @Id public String bic;
    @Column(name = "bank_name") public String bankName;
    public String country;
    public String region;
    @Column(name = "papss_participant") public boolean papssParticipant;
    public boolean allowed;
}
