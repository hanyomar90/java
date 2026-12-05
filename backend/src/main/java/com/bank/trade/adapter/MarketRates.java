package com.bank.trade.adapter;

import com.bank.trade.api.BusinessException;
import jakarta.enterprise.context.ApplicationScoped;
import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * Indicative mid-market rates (units of currency per 1 USD). Demo values only.
 * Production: treasury rate feed for indicative rates, Capital Market deals for SWIFT conversions,
 * and the PAPSS firm quote for PAPSS conversions (SAD 3.2 step 5).
 */
@ApplicationScoped
public class MarketRates {
    private static final Map<String, BigDecimal> PER_USD = new TreeMap<>(Map.ofEntries(
            Map.entry("USD", new BigDecimal("1")),
            Map.entry("EUR", new BigDecimal("0.92")),
            Map.entry("GBP", new BigDecimal("0.79")),
            Map.entry("CNY", new BigDecimal("7.10")),
            Map.entry("EGP", new BigDecimal("48.50")),
            Map.entry("NGN", new BigDecimal("1540")),
            Map.entry("KES", new BigDecimal("129")),
            Map.entry("GHS", new BigDecimal("15.40")),
            Map.entry("ZAR", new BigDecimal("18.20")),
            Map.entry("MAD", new BigDecimal("9.90")),
            Map.entry("XOF", new BigDecimal("603"))));

    /** Currencies PAPSS settles in for this bank (African local currencies). Reference data in production. */
    public static final Set<String> PAPSS_CURRENCIES = Set.of("EGP", "NGN", "KES", "GHS", "ZAR", "MAD", "XOF");

    public Set<String> currencies() { return PER_USD.keySet(); }

    public Map<String, BigDecimal> table() { return PER_USD; }

    /** Units of {@code to} for one unit of {@code from}. */
    public BigDecimal rate(String from, String to) {
        BigDecimal f = PER_USD.get(from), t = PER_USD.get(to);
        if (f == null || t == null) throw new BusinessException(400, "Currency " + (f == null ? from : to) + " is not supported.");
        return t.divide(f, new MathContext(12, RoundingMode.HALF_UP)).setScale(8, RoundingMode.HALF_UP);
    }

    public BigDecimal convert(BigDecimal amount, String from, String to) {
        if (from.equals(to)) return amount;
        return amount.multiply(rate(from, to)).setScale(2, RoundingMode.HALF_UP);
    }
}
