package com.bank.trade.adapter;

import jakarta.enterprise.context.ApplicationScoped;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Demo screening: any party name containing SANCTION, or a sanctioned country code, is a hit. */
@ApplicationScoped
public class MockScreeningAdapter implements ScreeningAdapter {
    private static final Set<String> SANCTIONED_COUNTRIES = Set.of("KP", "IR", "SY", "CU");

    @Override
    public Result screen(boolean trade, List<String> parties, List<String> countries) {
        String engine = trade ? "FIRCO_TRADE" : "FIRCO_CONTINUITY";
        for (String p : parties) {
            if (p != null && p.toUpperCase(Locale.ROOT).contains("SANCTION")) {
                return new Result(true, engine, "Possible match on party name \"" + p + "\"");
            }
        }
        for (String c : countries) {
            if (c != null && SANCTIONED_COUNTRIES.contains(c.toUpperCase(Locale.ROOT))) {
                return new Result(true, engine, "Country " + c + " is under sanctions");
            }
        }
        return new Result(false, engine, "No match");
    }
}
