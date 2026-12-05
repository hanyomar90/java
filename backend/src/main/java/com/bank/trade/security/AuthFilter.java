package com.bank.trade.security;

import jakarta.inject.Inject;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.jboss.resteasy.reactive.server.ServerRequestFilter;
import java.util.Map;

/** Resolves the bearer token on every /api call except sign-in and the public theme. */
public class AuthFilter {
    @Inject SessionStore store;
    @Inject CurrentUser currentUser;

    @ServerRequestFilter
    public Response filter(ContainerRequestContext ctx) {
        String path = ctx.getUriInfo().getPath();
        if (!path.startsWith("/api") || path.startsWith("/api/auth/login") || path.startsWith("/api/auth/demo-users")
                || path.equals("/api/branding") || path.startsWith("/api/branding/")) {
            return null;
        }
        String header = ctx.getHeaderString("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            var session = store.touch(header.substring(7).trim());
            if (session.isPresent()) {
                currentUser.set(session.get());
                return null;
            }
        }
        return Response.status(401).type(MediaType.APPLICATION_JSON)
                .entity(Map.of("message", "Your session has ended. Please sign in again.")).build();
    }
}
