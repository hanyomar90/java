package com.bank.trade.adapter;

import com.bank.trade.api.BusinessException;
import com.bank.trade.domain.CorePosting;
import com.bank.trade.domain.CustomerAccount;
import jakarta.enterprise.context.ApplicationScoped;
import java.math.BigDecimal;
import java.time.Instant;

/** Demo core banking: balances and holds in the customer_account table, postings in core_posting. */
@ApplicationScoped
public class MockCoreBankingAdapter implements CoreBankingAdapter {

    @Override
    public Account inquiry(String accountNo) {
        CustomerAccount a = CustomerAccount.findById(accountNo);
        if (a == null) return null;
        return new Account(a.accountNo, a.customerName, a.cif, a.branchCode, a.currency, a.accountStatus);
    }

    @Override
    public String placeHold(long requestId, String accountNo, BigDecimal amount, String currency) {
        return post(requestId, "HOLD", accountNo, amount, currency, a -> {
            if (a.available().compareTo(amount) < 0) {
                throw new BusinessException("The customer's available balance is not enough to cover the amount and fee ("
                        + amount.toPlainString() + " " + currency + ").");
            }
            a.heldAmount = a.heldAmount.add(amount);
        });
    }

    @Override
    public String releaseHold(long requestId, String accountNo, BigDecimal amount, String currency) {
        return post(requestId, "RELEASE", accountNo, amount, currency, a -> a.heldAmount = a.heldAmount.subtract(amount).max(BigDecimal.ZERO));
    }

    @Override
    public String debit(long requestId, String operation, String accountNo, BigDecimal amount, String currency) {
        return post(requestId, operation, accountNo, amount, currency, a -> {
            if (a.balance.subtract(a.heldAmount).compareTo(amount) < 0) throw new BusinessException("Insufficient funds for the debit.");
            a.balance = a.balance.subtract(amount);
        });
    }

    @Override
    public String credit(long requestId, String operation, String accountNo, BigDecimal amount, String currency) {
        return post(requestId, operation, accountNo, amount, currency, a -> a.balance = a.balance.add(amount));
    }

    private String post(long requestId, String op, String accountNo, BigDecimal amount, String currency,
                        java.util.function.Consumer<CustomerAccount> change) {
        long seq = CorePosting.count("requestId = ?1 and operation = ?2", requestId, op);
        String key = requestId + ":" + op + ":" + (seq + 1);
        String ref = "FT" + String.format("%08d", requestId) + op.substring(0, Math.min(3, op.length())) + (seq + 1);
        if (accountNo != null) {
            CustomerAccount a = CustomerAccount.findById(accountNo);
            if (a == null) throw new BusinessException(400, "Account " + accountNo + " was not found in core banking.");
            change.accept(a);
        }
        CorePosting p = new CorePosting();
        p.requestId = requestId;
        p.operation = op;
        p.idempotencyKey = key;
        p.accountNo = accountNo;
        p.amount = amount;
        p.currency = currency;
        p.coreRef = ref;
        p.postingStatus = "DONE";
        p.createdAt = Instant.now();
        p.persist();
        return ref;
    }
}
