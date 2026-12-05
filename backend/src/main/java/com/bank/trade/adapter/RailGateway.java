package com.bank.trade.adapter;

import com.bank.trade.domain.TradeRequest;

/**
 * Outbound rail. Production: PAPSS middleware (SAD 6.6) and SWIFT Alliance.
 * The gateway builds the message, stores it and hands it to the network; status comes back asynchronously.
 */
public interface RailGateway {
    /** @return the network reference */
    String send(TradeRequest r, String messageType, String payload);
}
