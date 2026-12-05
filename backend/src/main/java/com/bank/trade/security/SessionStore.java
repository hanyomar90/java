package com.bank.trade.security;

import jakarta.enterprise.context.ApplicationScoped;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Demo session store with a sliding idle timeout (SAD 6.7: 15 minutes).
 * In production this is replaced by Keycloak OIDC tokens (quarkus-oidc).
 */
@ApplicationScoped
public class SessionStore {
    private final Map<String, Session> sessions = new ConcurrentHashMap<>();
    private final Map<String, Instant> lastSeen = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();

    @ConfigProperty(name = "trade.session.idle-minutes", defaultValue = "15")
    long idleMinutes;

    public Session create(Session template) {
        byte[] b = new byte[32];
        random.nextBytes(b);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(b);
        Session s = new Session(token, template.username(), template.displayName(), template.branchCode(), template.roles());
        sessions.put(token, s);
        lastSeen.put(token, Instant.now());
        return s;
    }

    public Optional<Session> touch(String token) {
        Session s = sessions.get(token);
        if (s == null) return Optional.empty();
        Instant seen = lastSeen.get(token);
        if (seen == null || seen.plus(Duration.ofMinutes(idleMinutes)).isBefore(Instant.now())) {
            remove(token);
            return Optional.empty();
        }
        lastSeen.put(token, Instant.now());
        return Optional.of(s);
    }

    public void remove(String token) {
        sessions.remove(token);
        lastSeen.remove(token);
    }
}
