package com.bank.trade.branding;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.runtime.Startup;
import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;

/**
 * Loads the bank's theme once at start-up.
 * By default the GoTandem theme bundled in the jar is used. A bank points {@code trade.branding.dir} at a folder
 * holding {@code branding.json} plus its logo files; those files are then served from /api/branding/assets.
 * A theme that breaks the readability rules is refused and the default theme is used instead, with the reasons logged.
 */
@Startup
@ApplicationScoped
public class BrandingService {
    private static final Logger LOG = Logger.getLogger(BrandingService.class);

    @Inject ObjectMapper mapper;

    @ConfigProperty(name = "trade.branding.dir")
    Optional<String> dir;

    private volatile Branding current;
    private volatile String etag;
    private volatile List<String> refused = List.of();

    @PostConstruct
    void load() {
        Branding fallback = readDefault();
        Branding chosen = fallback;
        if (dir.isPresent() && !dir.get().isBlank()) {
            Path file = Path.of(dir.get(), "branding.json");
            try {
                Branding custom = mapper.readValue(file.toFile(), Branding.class);
                List<String> problems = BrandingValidator.problems(custom);
                if (problems.isEmpty()) {
                    chosen = custom;
                    LOG.infof("Using theme '%s' from %s", custom.name(), file);
                } else {
                    refused = problems;
                    LOG.warnf("Theme in %s refused, using the default theme instead: %s", file, String.join(" ", problems));
                }
            } catch (IOException e) {
                refused = List.of("The theme file could not be read: " + e.getMessage());
                LOG.warnf("Theme in %s could not be read, using the default theme: %s", file, e.getMessage());
            }
        }
        current = chosen;
        etag = Integer.toHexString(chosen.hashCode());
    }

    private Branding readDefault() {
        try (InputStream in = getClass().getResourceAsStream("/branding/default.json")) {
            return mapper.readValue(in, Branding.class);
        } catch (IOException e) {
            throw new IllegalStateException("The bundled default theme is missing", e);
        }
    }

    public Branding current() { return current; }

    public String etag() { return etag; }

    /** Reasons the configured theme was refused at start-up, empty if it was accepted or none was configured. */
    public List<String> refused() { return refused; }

    /** A logo or mark file: from the bank's folder first, then from the bundled defaults. */
    public Optional<byte[]> asset(String name) {
        if (!name.matches("[A-Za-z0-9._-]{1,80}") || name.startsWith(".") || name.endsWith(".json")) return Optional.empty();
        try {
            if (dir.isPresent() && !dir.get().isBlank()) {
                Path p = Path.of(dir.get()).resolve(name).normalize();
                if (p.startsWith(Path.of(dir.get()).normalize()) && Files.isRegularFile(p)) return Optional.of(Files.readAllBytes(p));
            }
            try (InputStream in = getClass().getResourceAsStream("/branding/" + name)) {
                return in == null ? Optional.empty() : Optional.of(in.readAllBytes());
            }
        } catch (IOException e) {
            return Optional.empty();
        }
    }
}
