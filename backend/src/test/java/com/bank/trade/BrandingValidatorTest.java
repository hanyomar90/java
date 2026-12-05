package com.bank.trade;

import com.bank.trade.branding.Branding;
import com.bank.trade.branding.BrandingValidator;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class BrandingValidatorTest {
    static Branding theme(String navy, String primary, String ground) {
        return new Branding("Bank Portal", "Bank", null, null, null, null, null, null, null,
                new Branding.Colors(navy, primary, "#E3F0F1", "#C8963E", ground),
                new Branding.Fonts("Inter", "IBM Plex Sans Arabic", null), "latn", null, "BANK");
    }

    @Test
    void goTandemDefaultPasses() {
        assertEquals(java.util.List.of(), BrandingValidator.problems(theme("#0E2A3B", "#1F6F78", "#F5F1E8")));
    }

    @Test
    void contrastMatchesWcag() {
        assertEquals(21.0, BrandingValidator.contrast("#000000", "#FFFFFF"), 0.01);
        assertTrue(BrandingValidator.contrast("#FFFFFF", "#1F6F78") > 5.5);
    }

    @Test
    void lightPrimaryIsRefused() {
        var p = BrandingValidator.problems(theme("#0E2A3B", "#7CC4CB", "#F5F1E8"));
        assertTrue(p.stream().anyMatch(s -> s.startsWith("White text on the primary colour")), p.toString());
    }

    @Test
    void primaryThatLooksLikeStatusGreenIsRefused() {
        var p = BrandingValidator.problems(theme("#0E2A3B", "#2F7A35", "#F5F1E8"));
        assertTrue(p.stream().anyMatch(s -> s.contains("green")), p.toString());
    }

    @Test
    void badHexIsExplained() {
        var p = BrandingValidator.problems(theme("navy", "#1F6F78", "#F5F1E8"));
        assertEquals("Colour navy must be a hex value like #1F6F78.", p.get(0));
    }
}
