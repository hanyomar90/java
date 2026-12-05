package com.bank.trade.branding;

/**
 * The theme a bank supplies. Every brand value in the portal comes from here; nothing brand-specific is compiled in.
 * Status colours (good, warn, bad) are deliberately not part of it: they mean the same in every bank.
 */
public record Branding(
        String name,
        String shortName,
        String nameAr,
        String shortNameAr,
        String tagline,
        String taglineAr,
        String logo,
        String logoOnDark,
        String mark,
        Colors colors,
        Fonts fonts,
        String digits,
        String slipFooter,
        String smsSender) {

    public record Colors(String navy, String primary, String primarySoft, String accent, String ground) {}

    /** Font family names; {@code stylesheet} optionally points at an @font-face CSS file in the bank's asset folder. */
    public record Fonts(String latin, String arabic, String stylesheet) {}
}
