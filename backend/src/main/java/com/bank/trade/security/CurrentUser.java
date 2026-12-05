package com.bank.trade.security;

import com.bank.trade.domain.Enums.Role;
import jakarta.enterprise.context.RequestScoped;
import java.util.EnumSet;
import java.util.Set;

/** The signed-in user for the current HTTP request. Filled by {@link AuthFilter}. */
@RequestScoped
public class CurrentUser {
    private String username;
    private String displayName;
    private String branchCode;
    private Set<Role> roles = EnumSet.noneOf(Role.class);

    void set(Session s) {
        this.username = s.username();
        this.displayName = s.displayName();
        this.branchCode = s.branchCode();
        this.roles = s.roles();
    }

    public String username() { return username; }
    public String displayName() { return displayName; }
    public String branchCode() { return branchCode; }
    public Set<Role> roles() { return roles; }
    public boolean has(Role r) { return roles.contains(r); }
    public boolean isBranchUser() { return has(Role.BRANCH_MAKER) || has(Role.BRANCH_CHECKER); }
    public boolean isAuthenticated() { return username != null; }
}
