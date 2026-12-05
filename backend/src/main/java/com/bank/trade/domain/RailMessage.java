package com.bank.trade.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.Instant;

@Entity
@Table(name = "rail_message")
public class RailMessage extends PanacheEntityBase {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    @Column(name = "request_id") public Long requestId;
    public String rail;
    @Column(name = "message_type") public String messageType;
    public String direction;
    @JdbcTypeCode(SqlTypes.LONG32VARCHAR) public String payload;
    @Column(name = "msg_status") public String msgStatus;
    @Column(name = "created_at") public Instant createdAt;
}
