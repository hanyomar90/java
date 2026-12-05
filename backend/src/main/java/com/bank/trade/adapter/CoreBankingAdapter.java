package com.bank.trade.adapter;

import java.math.BigDecimal;

/**
 * The only interface to the core banking system (SAD 6.5). Production implementation calls Temenos IRIS:
 * AC.LOCKED.EVENTS for holds, FUNDS.TRANSFER for debits, fees, credits and reversals.
 * Every operation carries an idempotency key; a repeated key returns the earlier result (lookup before retry).
 */
public interface CoreBankingAdapter {
    record Account(String accountNo, String customerName, String cif, String branchCode, String currency, String status) {}

    Account inquiry(String accountNo);
    String placeHold(long requestId, String accountNo, BigDecimal amount, String currency);
    String releaseHold(long requestId, String accountNo, BigDecimal amount, String currency);
    String debit(long requestId, String operation, String accountNo, BigDecimal amount, String currency);
    String credit(long requestId, String operation, String accountNo, BigDecimal amount, String currency);
}
