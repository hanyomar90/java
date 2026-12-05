package com.bank.trade.adapter;

import com.bank.trade.domain.RailMessage;
import com.bank.trade.domain.TradeRequest;
import jakarta.enterprise.context.ApplicationScoped;
import java.time.Instant;

/**
 * Demo gateway for both rails. It stores the outbound message; {@code NetworkSimulator} later plays the
 * network's answer (pacs.002 for PAPSS and MX, ACK for MT).
 */
@ApplicationScoped
public class MockRailGateway implements RailGateway {
    @Override
    public String send(TradeRequest r, String messageType, String payload) {
        RailMessage m = new RailMessage();
        m.requestId = r.id;
        m.rail = r.route.name();
        m.messageType = messageType;
        m.direction = "OUT";
        m.payload = payload;
        m.msgStatus = "SENT";
        m.createdAt = Instant.now();
        m.persist();
        return (r.route.name().equals("PAPSS") ? "PAPSS-" : "SWF-") + String.format("%010d", r.id) + "-" + m.id;
    }
}
