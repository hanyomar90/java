package com.bank.trade;

import com.bank.trade.domain.Enums.Product;
import com.bank.trade.domain.Enums.Route;
import com.bank.trade.service.RoutingService;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

@QuarkusTest
class RoutingServiceTest {
    @Inject RoutingService routing;

    @Test void papssParticipantInAfricaWithLocalCurrency() {
        assertEquals(Route.PAPSS, routing.decide(Product.OUTWARD_TRANSFER, null, "ECOCNGLA", "NGN").route());
    }
    @Test void usdToAfricanBankGoesBySwift() {
        var d = routing.decide(Product.OUTWARD_TRANSFER, null, "ECOCNGLA", "USD");
        assertEquals(Route.SWIFT, d.route());
        assertTrue(d.reason().contains("USD"));
    }
    @Test void nonParticipantGoesBySwift() {
        assertEquals(Route.SWIFT, routing.decide(Product.OUTWARD_TRANSFER, null, "SBZAZAJJ", "ZAR").route());
    }
    @Test void tradeInstrumentsUseMtMessages() {
        assertEquals("MT700", routing.decide(Product.LC, null, "ECOCNGLA", "NGN").messageType());
        assertEquals("MT760", routing.decide(Product.LG, null, "DEUTDEFF", "EUR").messageType());
        assertEquals("MT412", routing.decide(Product.IDC, "DA", "KCBLKENX", "KES").messageType());
    }
    @Test void idcPaymentFollowsPaymentRouting() {
        assertEquals(Route.PAPSS, routing.decide(Product.IDC, "DP", "KCBLKENX", "KES").route());
    }
}
