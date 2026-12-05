package com.bank.trade.branding;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Refuses a theme that would make the portal hard to read or confuse its status colours.
 * Rules (from the FX journey design): white text on primary and on navy needs at least 4.5:1 contrast,
 * primary used as link text on white needs 4.5:1, and primary must not be mistaken for the fixed
 * green, amber or red status colours.
 */
public final class BrandingValidator {
    public static final double MIN_CONTRAST = 4.5;
    /** CIE76 colour distance below which primary reads as a status colour. */
    public static final double MIN_STATUS_DISTANCE = 20;
    public static final Map<String, String> STATUS = Map.of("green (done)", "#2E7D32", "amber (warning)", "#9A5B00", "red (stopped)", "#B42318");

    private static final Pattern HEX = Pattern.compile("^#[0-9A-Fa-f]{6}$");
    private static final Pattern SMS_SENDER = Pattern.compile("^[A-Za-z0-9 ]{1,11}$");

    private BrandingValidator() {}

    /** Returns plain-language problems; an empty list means the theme can be used. */
    public static List<String> problems(Branding b) {
        List<String> out = new ArrayList<>();
        if (b == null) { out.add("The theme file is empty."); return out; }
        if (blank(b.name())) out.add("Give the portal a name.");
        if (b.smsSender() != null && !SMS_SENDER.matcher(b.smsSender()).matches())
            out.add("The SMS sender must be 1 to 11 letters or digits.");
        if (b.digits() != null && !b.digits().equals("latn") && !b.digits().equals("arab"))
            out.add("Digits must be \"latn\" (0-9) or \"arab\" (٠-٩).");
        var c = b.colors();
        if (c == null) { out.add("The theme has no colours."); return out; }
        Map<String, String> colours = new java.util.LinkedHashMap<>();
        colours.put("navy", c.navy());
        colours.put("primary", c.primary());
        colours.put("primarySoft", c.primarySoft());
        colours.put("accent", c.accent());
        colours.put("ground", c.ground());
        boolean allHex = true;
        for (var e : colours.entrySet()) {
            if (e.getValue() == null || !HEX.matcher(e.getValue()).matches()) {
                out.add("Colour " + e.getKey() + " must be a hex value like #1F6F78.");
                allHex = false;
            }
        }
        if (!allHex) return out;
        check(out, contrast("#FFFFFF", c.primary()), "White text on the primary colour");
        check(out, contrast("#FFFFFF", c.navy()), "White text on the navy colour");
        check(out, contrast(c.primary(), "#FFFFFF"), "Primary links on white");
        check(out, contrast(c.navy(), c.ground()), "Navy text on the page ground");
        for (var s : STATUS.entrySet()) {
            double d = distance(c.primary(), s.getValue());
            if (d < MIN_STATUS_DISTANCE)
                out.add(String.format(Locale.ROOT, "The primary colour is too close to the %s status colour (distance %.0f, needs %.0f). Pick a colour people will not read as a status.", s.getKey(), d, MIN_STATUS_DISTANCE));
        }
        return out;
    }

    private static void check(List<String> out, double ratio, String what) {
        if (ratio < MIN_CONTRAST)
            out.add(String.format(Locale.ROOT, "%s is %.2f:1; it needs at least %.1f:1. Use a darker colour.", what, ratio, MIN_CONTRAST));
    }

    private static boolean blank(String s) { return s == null || s.isBlank(); }

    static double[] rgb(String hex) {
        int v = Integer.parseInt(hex.substring(1), 16);
        return new double[] { (v >> 16 & 255) / 255.0, (v >> 8 & 255) / 255.0, (v & 255) / 255.0 };
    }

    private static double lin(double ch) { return ch <= 0.04045 ? ch / 12.92 : Math.pow((ch + 0.055) / 1.055, 2.4); }

    static double luminance(String hex) {
        double[] c = rgb(hex);
        return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    }

    /** WCAG 2 contrast ratio. */
    public static double contrast(String a, String b) {
        double la = luminance(a), lb = luminance(b);
        return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    }

    /** CIE76 distance in Lab space (D65). */
    public static double distance(String a, String b) {
        double[] x = lab(a), y = lab(b);
        return Math.sqrt(Math.pow(x[0] - y[0], 2) + Math.pow(x[1] - y[1], 2) + Math.pow(x[2] - y[2], 2));
    }

    static double[] lab(String hex) {
        double[] c = rgb(hex);
        double r = lin(c[0]), g = lin(c[1]), bl = lin(c[2]);
        double x = (0.4124 * r + 0.3576 * g + 0.1805 * bl) / 0.95047;
        double y = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
        double z = (0.0193 * r + 0.1192 * g + 0.9505 * bl) / 1.08883;
        double fx = f(x), fy = f(y), fz = f(z);
        return new double[] { 116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz) };
    }

    private static double f(double t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16.0 / 116; }
}
