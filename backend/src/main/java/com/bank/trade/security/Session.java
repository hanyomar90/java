package com.bank.trade.security;

import com.bank.trade.domain.Enums.Role;
import java.util.Set;

public record Session(String token, String username, String displayName, String branchCode, Set<Role> roles) {}
