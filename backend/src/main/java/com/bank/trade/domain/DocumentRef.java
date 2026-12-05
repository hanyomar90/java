package com.bank.trade.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.Instant;

@Entity
@Table(name = "document_ref")
public class DocumentRef extends PanacheEntityBase {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    @Column(name = "request_id") public Long requestId;
    @Column(name = "file_name") public String fileName;
    @Column(name = "content_type") public String contentType;
    @Column(name = "size_bytes") public long sizeBytes;
    @Basic(fetch = FetchType.LAZY) @JdbcTypeCode(SqlTypes.LONG32VARBINARY) @Column(name = "file_content") public byte[] content;
    @Column(name = "uploaded_by") public String uploadedBy;
    @Column(name = "uploaded_at") public Instant uploadedAt;
}
