package com.bank.trade.service;

import com.bank.trade.domain.Enums.Status;
import com.bank.trade.domain.TradeRequest;
import io.quarkus.scheduler.Scheduled;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import java.time.Instant;
import java.util.List;
import java.util.Locale;

/**
 * Plays the role of the status poller (SAD 6.1) against the mocked rails. A beneficiary whose name contains
 * REJECT is rejected, one containing TIMEOUT goes to investigation, anything else is accepted.
 */
@ApplicationScoped
public class NetworkSimulator {
    @Inject WorkflowService workflow;

    @ConfigProperty(name = "trade.rail.mock.ack-delay-seconds", defaultValue = "4")
    long delaySeconds;

    @Scheduled(every = "2s", concurrentExecution = Scheduled.ConcurrentExecution.SKIP)
    void poll() {
        for (Long id : due()) {
            TradeRequest r = TradeRequest.findById(id);
            String name = r == null || r.counterpartyName == null ? "" : r.counterpartyName.toUpperCase(Locale.ROOT);
            String outcome = name.contains("REJECT") ? "REJECTED" : name.contains("TIMEOUT") ? "TIMEOUT" : "ACCEPTED";
            workflow.applyNetworkStatus(id, outcome);
        }
    }

    @Transactional
    List<Long> due() {
        Instant cutoff = Instant.now().minusSeconds(delaySeconds);
        return TradeRequest.<TradeRequest>list("status = ?1 and updatedAt < ?2", Status.SUBMITTED, cutoff)
                .stream().map(r -> r.id).toList();
    }
}
