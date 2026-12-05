package com.bank.trade.adapter;

import java.util.List;

/** Sanctions screening. Production: Firco Continuity (normal) and Firco Trade (trade), SAD AD-05. */
public interface ScreeningAdapter {
    record Result(boolean hit, String engine, String note) {}

    /** @param trade true selects Firco Trade, false Firco Continuity */
    Result screen(boolean trade, List<String> parties, List<String> countries);
}
