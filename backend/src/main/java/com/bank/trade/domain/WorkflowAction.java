package com.bank.trade.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;

@Entity
@Table(name = "workflow_action")
public class WorkflowAction extends PanacheEntityBase {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    @Column(name = "request_id") public Long requestId;
    public String actor;
    @Column(name = "actor_role") public String actorRole;
    @Column(name = "action_code") public String actionCode;
    @Column(name = "from_status") public String fromStatus;
    @Column(name = "to_status") public String toStatus;
    @Column(name = "action_comment") public String comment;
    @Column(name = "hash_seen") public String hashSeen;
    @Column(name = "created_at") public Instant createdAt;

    public static List<WorkflowAction> forRequest(Long requestId) {
        return list("requestId = ?1 order by id", requestId);
    }
}
