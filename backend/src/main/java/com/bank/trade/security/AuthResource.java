package com.bank.trade.security;

import com.bank.trade.api.BusinessException;
import com.bank.trade.domain.AppUser;
import com.bank.trade.domain.Enums.Role;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.stream.Collectors;

@Path("/api/auth")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class AuthResource {
    @Inject SessionStore store;
    @Inject CurrentUser currentUser;

    public record LoginRequest(String username, String password) {}
    public record UserView(String username, String displayName, String branchCode, Set<Role> roles) {}
    public record LoginResponse(String token, UserView user) {}

    @POST @Path("/login") @Transactional
    public LoginResponse login(LoginRequest req) {
        if (req == null || req.username() == null) throw new BusinessException(401, "Enter your user name and password.");
        AppUser u = AppUser.findById(req.username().trim().toLowerCase(Locale.ROOT));
        if (u == null || !u.passwordHash.equals(sha256(req.password() == null ? "" : req.password()))) {
            throw new BusinessException(401, "The user name or password is not correct.");
        }
        Set<Role> roles = Arrays.stream(u.roles.split(",")).map(String::trim).map(Role::valueOf)
                .collect(Collectors.toCollection(() -> EnumSet.noneOf(Role.class)));
        Session s = store.create(new Session(null, u.username, u.displayName, u.branchCode, roles));
        return new LoginResponse(s.token(), new UserView(u.username, u.displayName, u.branchCode, roles));
    }

    @GET @Path("/me")
    public UserView me() {
        return new UserView(currentUser.username(), currentUser.displayName(), currentUser.branchCode(), currentUser.roles());
    }

    @POST @Path("/logout")
    public void logout(@HeaderParam("Authorization") String header) {
        if (header != null && header.startsWith("Bearer ")) store.remove(header.substring(7).trim());
    }

    /** Demo only: the sign-in screen lists the seeded users so testers can switch roles quickly. */
    @GET @Path("/demo-users")
    public List<Map<String, String>> demoUsers() {
        return AppUser.<AppUser>listAll().stream()
                .sorted(Comparator.comparing(u -> u.username))
                .map(u -> Map.of("username", u.username, "displayName", u.displayName, "roles", u.roles,
                        "branchCode", u.branchCode == null ? "" : u.branchCode))
                .toList();
    }

    static String sha256(String s) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(d);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
