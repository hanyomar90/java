package com.bank.trade.service;

import com.bank.trade.adapter.MarketRates;
import com.bank.trade.domain.BankDirectory;
import com.bank.trade.domain.Enums.Product;
import com.bank.trade.domain.Enums.Route;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.ArrayList;
import java.util.List;

/** Functional spec section 5: chooses PAPSS or SWIFT and the message type. */
@ApplicationScoped
public class RoutingService {

    public record Decision(Route route, String reason, String messageType, BankDirectory bank) {}

    public Decision decide(Product product, String idcTerms, String bankBic, String currency) {
        BankDirectory bank = bankBic == null ? null : BankDirectory.findById(bankBic.trim().toUpperCase());
        switch (product) {
            case FX:
                return new Decision(Route.NONE, "Customer FX deal: booked by Capital Market, no rail message.", null, bank);
            case LC:
                return new Decision(Route.SWIFT, "Letters of credit are issued by SWIFT MT700. PAPSS carries payments only.", "MT700", bank);
            case LG:
                return new Decision(Route.SWIFT, "Guarantees are issued by SWIFT MT760. PAPSS carries payments only.", "MT760", bank);
            case IDC:
                if ("DA".equals(idcTerms)) {
                    return new Decision(Route.SWIFT, "Acceptance under a D/A collection is advised by SWIFT MT412; payment follows at maturity.", "MT412", bank);
                }
                break;
            default:
                break;
        }
        List<String> failed = new ArrayList<>();
        if (bank == null) failed.add("the bank is not in the bank directory");
        else {
            if (!bank.papssParticipant) failed.add(bank.bankName + " is not a PAPSS participant");
            if (!"AFRICA".equals(bank.region)) failed.add("the bank is outside Africa");
        }
        if (currency == null || !MarketRates.PAPSS_CURRENCIES.contains(currency)) {
            failed.add((currency == null ? "the currency" : currency) + " is not an African local currency settled on PAPSS");
        }
        if (failed.isEmpty()) {
            return new Decision(Route.PAPSS, bank.bankName + " is a PAPSS participant in Africa and " + currency
                    + " settles on PAPSS.", "pacs.008", bank);
        }
        return new Decision(Route.SWIFT, "SWIFT because " + String.join(", and ", failed) + ".", "pacs.008", bank);
    }
}
