package com.bank.trade.api;

import com.bank.trade.api.Views.*;
import com.bank.trade.domain.*;
import com.bank.trade.domain.Enums.*;
import com.bank.trade.security.CurrentUser;
import com.bank.trade.service.WorkflowService;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.hibernate.orm.panache.PanacheQuery;
import io.quarkus.panache.common.Sort;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.jboss.resteasy.reactive.RestForm;
import org.jboss.resteasy.reactive.multipart.FileUpload;
import java.nio.file.Files;
import java.time.Instant;
import java.util.*;

@Path("/api/requests")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class RequestResource {
    @Inject WorkflowService workflow;
    @Inject CurrentUser user;
    @Inject ObjectMapper mapper;

    static final Set<String> ALLOWED_TYPES = Set.of("application/pdf", "image/png", "image/jpeg");
    static final long MAX_BYTES = 5L * 1024 * 1024;

    @GET
    public List<RequestSummary> list(@QueryParam("status") String status, @QueryParam("product") String product,
                                     @QueryParam("route") String route, @QueryParam("q") String q,
                                     @QueryParam("direction") String direction) {
        StringBuilder jpql = new StringBuilder("1 = 1");
        Map<String, Object> p = new HashMap<>();
        if (user.isBranchUser() && user.branchCode() != null) { jpql.append(" and branchCode = :branch"); p.put("branch", user.branchCode()); }
        if (status != null && !status.isBlank()) {
            List<Status> sts = Arrays.stream(status.split(",")).map(String::trim).map(Status::valueOf).toList();
            jpql.append(" and status in :status"); p.put("status", sts);
        }
        if (product != null && !product.isBlank()) { jpql.append(" and product = :product"); p.put("product", Product.valueOf(product)); }
        if (route != null && !route.isBlank()) { jpql.append(" and route = :route"); p.put("route", Route.valueOf(route)); }
        if (direction != null && !direction.isBlank()) { jpql.append(" and direction = :direction"); p.put("direction", direction); }
        if (q != null && !q.isBlank()) {
            jpql.append(" and (lower(reference) like :q or lower(customerName) like :q or lower(counterpartyName) like :q)");
            p.put("q", "%" + q.trim().toLowerCase(Locale.ROOT) + "%");
        }
        PanacheQuery<TradeRequest> query = TradeRequest.find(jpql.toString(), Sort.descending("updatedAt"), p);
        return query.page(0, 200).list().stream().map(RequestSummary::of).toList();
    }

    @GET @Path("/{id}")
    public Map<String, Object> get(@PathParam("id") long id) {
        TradeRequest r = visible(id);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("request", RequestSummary.of(r));
        Map<String, Object> f = new LinkedHashMap<>();
        f.put("txnType", r.txnType);
        f.put("customerCif", r.customerCif);
        f.put("debitAccount", r.debitAccount);
        f.put("accountCurrency", r.accountCurrency);
        f.put("counterpartyCountry", r.counterpartyCountry);
        f.put("counterpartyAccount", r.counterpartyAccount);
        f.put("counterpartyBankBic", r.counterpartyBankBic);
        f.put("routeReason", r.routeReason);
        f.put("feeAmount", r.feeAmount);
        f.put("feeCurrency", r.feeCurrency);
        f.put("holdAmount", r.holdAmount);
        f.put("screeningStatus", r.screeningStatus);
        f.put("screeningEngine", r.screeningEngine);
        f.put("screeningNote", r.screeningNote);
        f.put("screenedAt", r.screenedAt);
        f.put("integrityHash", r.integrityHash);
        f.put("fxRate", r.fxRate);
        f.put("fxSource", r.fxSource);
        f.put("debitAmount", r.debitAmount);
        f.put("endToEndId", r.endToEndId);
        f.put("uetr", r.uetr);
        f.put("networkRef", r.networkRef);
        f.put("submittedAt", r.submittedAt);
        f.put("needsCapitalMarketDeal", r.isOutward() && workflow.needsCapitalMarketDeal(r));
        try { f.put("details", mapper.readTree(r.details == null ? "{}" : r.details)); } catch (Exception e) { f.put("details", Map.of()); }
        m.put("fields", f);
        m.put("actions", WorkflowAction.forRequest(r.id).stream().map(ActionView::of).toList());
        m.put("messages", RailMessage.<RailMessage>list("requestId = ?1 order by id", r.id).stream().map(MessageView::of).toList());
        m.put("documents", DocumentRef.<DocumentRef>list("requestId = ?1 order by id", r.id).stream().map(DocumentView::of).toList());
        m.put("postings", CorePosting.<CorePosting>list("requestId = ?1 order by id", r.id).stream().map(PostingView::of).toList());
        m.put("deals", FxDeal.<FxDeal>list("requestId = ?1 order by id", r.id).stream().map(d -> DealView.of(d, r)).toList());
        m.put("allowedActions", workflow.allowedActions(r));
        m.put("blockedReason", workflow.blockedReason(r));
        m.put("canEdit", user.has(Role.BRANCH_MAKER) && (r.status == Status.DRAFT || r.status == Status.RETURNED)
                && (user.branchCode() == null || user.branchCode().equals(r.branchCode)));
        return m;
    }

    @POST
    public Map<String, Object> create(WorkflowService.RequestInput in) {
        TradeRequest r = workflow.create(in);
        return Map.of("id", r.id, "reference", r.reference);
    }

    @PUT @Path("/{id}")
    public Map<String, Object> update(@PathParam("id") long id, WorkflowService.RequestInput in) {
        TradeRequest r = workflow.update(id, in);
        return Map.of("id", r.id, "reference", r.reference);
    }

    @POST @Path("/preview")
    public WorkflowService.Preview preview(WorkflowService.RequestInput in) {
        return workflow.preview(in);
    }

    @POST @Path("/{id}/actions")
    public Map<String, Object> act(@PathParam("id") long id, WorkflowService.ActionInput in) {
        TradeRequest r = workflow.act(id, in);
        return Map.of("id", r.id, "status", r.status);
    }

    @POST @Path("/{id}/documents") @Consumes(MediaType.MULTIPART_FORM_DATA) @Transactional
    public DocumentView upload(@PathParam("id") long id, @RestForm("file") FileUpload file) throws Exception {
        TradeRequest r = visible(id);
        if (!user.has(Role.BRANCH_MAKER) || (r.status != Status.DRAFT && r.status != Status.RETURNED)) {
            throw new BusinessException("Documents can be added only by the branch maker before the request is submitted.");
        }
        if (file == null) throw new BusinessException(400, "Choose a file to upload.");
        if (file.size() > MAX_BYTES) throw new BusinessException(400, "The file is larger than 5 MB.");
        byte[] bytes = Files.readAllBytes(file.uploadedFile());
        String type = sniff(bytes);
        if (type == null || !ALLOWED_TYPES.contains(type)) throw new BusinessException(400, "Only PDF, PNG and JPEG files are accepted.");
        DocumentRef d = new DocumentRef();
        d.requestId = r.id;
        d.fileName = file.fileName();
        d.contentType = type;
        d.sizeBytes = bytes.length;
        d.content = bytes;
        d.uploadedBy = user.username();
        d.uploadedAt = Instant.now();
        d.persist();
        return DocumentView.of(d);
    }

    @DELETE @Path("/{id}/documents/{docId}") @Transactional
    public void deleteDocument(@PathParam("id") long id, @PathParam("docId") long docId) {
        TradeRequest r = visible(id);
        if (!user.has(Role.BRANCH_MAKER) || (r.status != Status.DRAFT && r.status != Status.RETURNED)) {
            throw new BusinessException("Documents are read-only after submission.");
        }
        DocumentRef.delete("id = ?1 and requestId = ?2", docId, id);
    }

    @GET @Path("/{id}/documents/{docId}") @Produces(MediaType.WILDCARD)
    public Response download(@PathParam("id") long id, @PathParam("docId") long docId) {
        visible(id);
        DocumentRef d = DocumentRef.find("id = ?1 and requestId = ?2", docId, id).firstResult();
        if (d == null) throw new BusinessException(404, "Document not found.");
        return Response.ok(d.content, d.contentType)
                .header("Content-Disposition", "inline; filename=\"" + d.fileName.replace("\"", "") + "\"").build();
    }

    /** Checks the file by its content, not its name (SAD SR-12). Virus scanning is done by the document service in production. */
    static String sniff(byte[] b) {
        if (b.length > 4 && b[0] == '%' && b[1] == 'P' && b[2] == 'D' && b[3] == 'F') return "application/pdf";
        if (b.length > 8 && (b[0] & 0xff) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return "image/png";
        if (b.length > 3 && (b[0] & 0xff) == 0xFF && (b[1] & 0xff) == 0xD8 && (b[2] & 0xff) == 0xFF) return "image/jpeg";
        return null;
    }

    private TradeRequest visible(long id) {
        TradeRequest r = TradeRequest.findById(id);
        if (r == null || (user.isBranchUser() && user.branchCode() != null && !user.branchCode().equals(r.branchCode))) {
            throw new BusinessException(404, "Request not found.");
        }
        return r;
    }
}
