package com.bank.trade.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;

@Entity
@Table(name = "app_user")
public class AppUser extends PanacheEntityBase {
    @Id public String username;
    @Column(name = "display_name") public String displayName;
    public String roles;
    @Column(name = "branch_code") public String branchCode;
    @Column(name = "password_hash") public String passwordHash;
}
