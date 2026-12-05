package com.bank.trade.service;

import com.bank.trade.adapter.CoreBankingAdapter;
import com.bank.trade.adapter.MarketRates;
import com.bank.trade.adapter.MessageBuilder;
import com.bank.trade.adapter.RailGateway;
import com.bank.trade.adapter.ScreeningAdapter;
import com.bank.trade.api.BusinessException;
import com.bank.trade.domain.*;
import com.bank.trade.domain.Enums.*;
import com.bank.trade.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

/**
 * The request lifecycle (functional spec sections 3 and 4). Every rule that protects money or separation of
 * duties is enforced here, never only in the screens (SAD AD-08).
 */
@ApplicationScoped
public class WorkflowService {
    @Inject CurrentUser user;
    @Inject RoutingService routing;
    @Inject FeeService fees;
    @Inject MarketRates rates;
    @Inject ScreeningAdapter screening;
    @Inject CoreBankingAdapter core;
    @Inject RailGateway rail;
    @Inject MessageBuilder messages;
    @Inject ObjectMapper mapper;

    static final Duration RESCREEN_AFTER = Duration.ofHours(24);
    static final BigDecimal FX_BUFFER = new BigDecimal("1.02");

    // ------------------------------------------------------------------ capture

    public record RequestInput(Product product, String txnType, String debitAccount, String counterpartyName,
                               String counterpartyCountry, String counterpartyAccount, String counterpartyBankBic,
                               BigDecimal amount, String currency, JsonNode details) {}

    @Transactional
    public TradeRequest create(RequestInput in) {
        requireRole(Role.BRANCH_MAKER, "Only a branch maker can capture a new request.");
        if (in.product() == null || in.product() == Product.INWARD_TRANSFER) throw new BusinessException(400, "Choose a product to capture.");
        TradeRequest r = new TradeRequest();
        r.product = in.product();
        r.direction = "OUTWARD";
        r.status = Status.DRAFT;
        r.branchCode = user.branchCode();
        r.createdBy = user.username();
        r.createdAt = Instant.now();
        apply(r, in);
        r.persist();
        r.reference = referenceFor(r.product, r.id);
        record(r, Action.CREATE, null, Status.DRAFT, null);
        return r;
    }

    @Transactional
    public TradeRequest update(long id, RequestInput in) {
        TradeRequest r = load(id);
        requireRole(Role.BRANCH_MAKER, "Only a branch maker can change a request.");
        requireBranch(r);
        if (r.status != Status.DRAFT && r.status != Status.RETURNED) {
            throw new BusinessException("This request is locked because it has been submitted. Ask an approver to return it if it needs a correction.");
        }
        if (in.product() != null && in.product() != r.product) throw new BusinessException(400, "The product cannot be changed. Start a new request instead.");
        apply(r, in);
        return r;
    }

    private void apply(TradeRequest r, RequestInput in) {
        r.txnType = in.txnType() != null ? in.txnType()
                : (r.product == Product.LC || r.product == Product.LG || r.product == Product.IDC) ? "TRADE" : "NORMAL";
        r.debitAccount = blankToNull(in.debitAccount());
        if (r.debitAccount != null) {
            CustomerAccount a = CustomerAccount.findById(r.debitAccount);
            if (a == null) throw new BusinessException(400, "Account " + r.debitAccount + " was not found.");
            if (user.branchCode() != null && !user.branchCode().equals(a.branchCode)) {
                throw new BusinessException(403, "Account " + a.accountNo + " belongs to another branch.");
            }
            r.customerName = a.customerName;
            r.customerCif = a.cif;
            r.accountCurrency = a.currency;
        }
        r.counterpartyName = blankToNull(in.counterpartyName());
        r.counterpartyCountry = upper(in.counterpartyCountry());
        r.counterpartyAccount = blankToNull(in.counterpartyAccount());
        r.counterpartyBankBic = upper(in.counterpartyBankBic());
        if (r.counterpartyBankBic != null) {
            BankDirectory b = BankDirectory.findById(r.counterpartyBankBic);
            r.counterpartyBankName = b == null ? null : b.bankName;
            if (r.counterpartyCountry == null && b != null) r.counterpartyCountry = b.country;
        }
        r.amount = in.amount() == null ? BigDecimal.ZERO : in.amount();
        r.currency = upper(in.currency());
        if (r.currency == null) r.currency = "USD";
        r.details = in.details() == null ? "{}" : in.details().toString();
        r.eventType = eventTypeFor(r.product, detail(r, "terms"));
        r.updatedAt = Instant.now();
        var d = routing.decide(r.product, detail(r, "terms"), r.counterpartyBankBic, r.currency);
        r.route = d.route();
        r.routeReason = d.reason();
        r.messageType = d.messageType();
        var fee = fees.quote(r.product, r.route, r.amount, r.currency);
        r.feeAmount = fee.amount();
        r.feeCurrency = fee.currency();
    }

    // ------------------------------------------------------------------ preview (live route, fee and FX on the capture screen)

    public record Preview(Route route, String routeReason, String messageType, BigDecimal feeAmount, String feeCurrency,
                          String feeBasis, String accountCurrency, boolean fxRequired, String fxSource,
                          BigDecimal indicativeRate, BigDecimal estimatedDebit, BigDecimal estimatedHold,
                          String bankName, Boolean bankAllowed, Boolean papssParticipant, BigDecimal availableBalance,
                          List<String> warnings) {}

    public Preview preview(RequestInput in) {
        Product p = in.product() == null ? Product.OUTWARD_TRANSFER : in.product();
        String terms = in.details() != null && in.details().hasNonNull("terms") ? in.details().get("terms").asText() : null;
        String ccy = upper(in.currency()) == null ? "USD" : upper(in.currency());
        BigDecimal amount = in.amount() == null ? BigDecimal.ZERO : in.amount();
        var d = routing.decide(p, terms, in.counterpartyBankBic(), ccy);
        var fee = fees.quote(p, d.route(), amount, ccy);
        List<String> warnings = new ArrayList<>();
        CustomerAccount acct = in.debitAccount() == null ? null : CustomerAccount.findById(in.debitAccount());
        String acctCcy = acct == null ? null : acct.currency;
        TradeRequest tmp = new TradeRequest();
        tmp.product = p;
        tmp.amount = amount;
        tmp.currency = ccy;
        tmp.details = in.details() == null ? "{}" : in.details().toString();
        tmp.accountCurrency = acctCcy;
        BigDecimal base = debitBase(tmp);
        boolean fxRequired = acctCcy != null && !acctCcy.equals(ccy) && base.signum() > 0;
        String fxSource = !fxRequired ? null : (p == Product.FX || d.route() != Route.PAPSS) ? "CAPITAL_MARKET_DEAL" : "PAPSS_FIRM_QUOTE";
        BigDecimal rate = acctCcy == null ? null : rates.rate(ccy, acctCcy);
        BigDecimal debit = acctCcy == null ? null : rates.convert(base, ccy, acctCcy);
        BigDecimal hold = acctCcy == null ? null : holdFor(base, ccy, acctCcy, fee.amount(), fee.currency());
        if (acct != null && hold != null && acct.available().compareTo(hold) < 0) warnings.add("The available balance does not cover the amount and fee.");
        if (acct != null && !"ACTIVE".equals(acct.accountStatus)) warnings.add("The debit account is " + acct.accountStatus.toLowerCase() + ".");
        if (d.bank() != null && !d.bank().allowed) warnings.add(d.bank().bankName + " is not on Compliance's allowed bank list. The request will be blocked.");
        if (d.bank() == null && in.counterpartyBankBic() != null && !in.counterpartyBankBic().isBlank() && p != Product.FX) {
            warnings.add("This BIC is not in the bank directory, so it is not on the allowed bank list.");
        }
        return new Preview(d.route(), d.reason(), d.messageType(), fee.amount(), fee.currency(), fee.basis(), acctCcy, fxRequired,
                fxSource, rate, debit, hold, d.bank() == null ? null : d.bank().bankName,
                d.bank() == null ? null : d.bank().allowed, d.bank() == null ? null : d.bank().papssParticipant,
                acct == null ? null : acct.available(), warnings);
    }

    // ------------------------------------------------------------------ actions

    public record ActionInput(String action, String comment, String decision) {}

    @Transactional
    public TradeRequest act(long id, ActionInput in) {
        TradeRequest r = load(id);
        Action action;
        try {
            action = Action.valueOf(in.action());
        } catch (Exception e) {
            throw new BusinessException(400, "Unknown action " + in.action() + ".");
        }
        if ((action == Action.RETURN || action == Action.REJECT) && (in.comment() == null || in.comment().isBlank())) {
            throw new BusinessException(400, "Add a comment so the maker knows what to change.");
        }
        if ("INWARD".equals(r.direction)) return actInward(r, action, in);
        switch (action) {
            case SUBMIT -> submit(r);
            case APPROVE -> approve(r, in);
            case RETURN -> returnOrReject(r, Status.RETURNED, Action.RETURN, in.comment());
            case REJECT -> returnOrReject(r, Status.CANCELLED, Action.REJECT, in.comment());
            default -> throw new BusinessException(400, "This action is not available here.");
        }
        return r;
    }

    private void submit(TradeRequest r) {
        requireRole(Role.BRANCH_MAKER, "Only a branch maker can submit.");
        requireBranch(r);
        if (r.status != Status.DRAFT && r.status != Status.RETURNED) throw new BusinessException("Only a draft or returned request can be submitted.");
        validate(r);
        Status from = r.status;
        // R-WF-1: allowed bank list and sanctions screening before anything else
        if (r.product != Product.FX) {
            BankDirectory bank = BankDirectory.findById(r.counterpartyBankBic);
            if (bank == null || !bank.allowed) {
                r.screeningStatus = "BLOCKED_BANK";
                r.screeningNote = (bank == null ? r.counterpartyBankBic : bank.bankName) + " is not on Compliance's allowed bank list.";
                r.status = Status.BLOCKED;
                record(r, Action.SUBMIT, from, Status.BLOCKED, r.screeningNote);
                return;
            }
        }
        runScreening(r);
        r.submittedAt = Instant.now();
        if ("HIT".equals(r.screeningStatus)) {
            r.status = Status.BLOCKED;
            record(r, Action.SUBMIT, from, Status.BLOCKED, "Blocked by screening: " + r.screeningNote);
            return;
        }
        // R-WF-2: hold amount plus fee (LG and LC: the cash margin)
        r.holdAmount = holdFor(debitBase(r), r.currency, r.accountCurrency, r.feeAmount, r.feeCurrency);
        if (r.holdAmount.signum() > 0) core.placeHold(r.id, r.debitAccount, r.holdAmount, r.accountCurrency);
        r.endToEndId = r.reference;
        if (r.uetr == null) r.uetr = UUID.randomUUID().toString();
        r.integrityHash = hash(r);
        r.status = Status.PENDING_BRANCH_CHECKER;
        record(r, Action.SUBMIT, from, r.status, null);
    }

    private void approve(TradeRequest r, ActionInput in) {
        switch (r.status) {
            case PENDING_BRANCH_CHECKER -> {
                requireRole(Role.BRANCH_CHECKER, "This request is waiting for the branch checker.");
                requireBranch(r);
                requireNotActed(r);
                checkHash(r);
                Status next;
                if (r.product == Product.FX) {
                    createDeal(r);
                    next = Status.PENDING_FX;
                } else {
                    next = Status.PENDING_OPS_MAKER;
                }
                move(r, Action.APPROVE, next, in.comment());
            }
            case PENDING_OPS_MAKER -> {
                requireRole(Role.OPS_MAKER, "This request is waiting for Central Operations review.");
                requireNotActed(r);
                checkHash(r);
                Status next = Status.PENDING_OPS_CHECKER;
                if (needsCapitalMarketDeal(r)) {
                    createDeal(r);
                    next = Status.PENDING_FX;
                }
                move(r, Action.APPROVE, next, in.comment());
            }
            case PENDING_OPS_CHECKER -> {
                requireRole(Role.OPS_CHECKER, "This request is waiting for Central Operations authorization.");
                requireNotActed(r);
                release(r, in.comment());
            }
            case INVESTIGATION -> {
                requireRole(Role.OPS_CHECKER, "Only a Central Operations checker can close an investigation.");
                if ("CONFIRM_ACCEPTED".equals(in.decision())) {
                    move(r, Action.APPROVE, Status.ACCEPTED, in.comment());
                } else if ("CONFIRM_REJECTED".equals(in.decision())) {
                    reverseDebit(r);
                    move(r, Action.APPROVE, Status.REJECTED, in.comment());
                } else {
                    throw new BusinessException(400, "Choose whether PAPSS or SWIFT confirmed the payment as accepted or rejected.");
                }
            }
            default -> throw new BusinessException("Nothing to approve: the request is " + label(r.status) + ".");
        }
    }

    /** Final authorization: re-check, convert, debit, post the fee and send to the rail. */
    private void release(TradeRequest r, String comment) {
        String now = hash(r);
        if (!now.equals(r.integrityHash)) {
            throw new BusinessException("The payment details changed after approval (integrity check failed). Return the request so the chain can start again.");
        }
        if (r.screenedAt == null || r.screenedAt.plus(RESCREEN_AFTER).isBefore(Instant.now())) {
            runScreening(r);
            if ("HIT".equals(r.screeningStatus)) {
                releaseHold(r);
                move(r, Action.SCREEN, Status.BLOCKED, "Re-screening before release found a hit: " + r.screeningNote);
                return;
            }
        }
        BigDecimal base = debitBase(r);
        if (!r.accountCurrency.equals(r.currency) && base.signum() > 0) {
            if (needsCapitalMarketDeal(r)) {
                FxDeal deal = FxDeal.find("requestId = ?1 and status = ?2", r.id, DealStatus.BOOKED).firstResult();
                if (deal == null) throw new BusinessException("The FX deal for this request is not booked yet.");
                r.fxRate = deal.customerRate;
                r.fxSource = "CAPITAL_MARKET " + deal.reference;
            } else {
                // PAPSS firm quote (mock: mid rate plus 25 bps)
                r.fxRate = rates.rate(r.currency, r.accountCurrency).multiply(new BigDecimal("1.0025")).setScale(8, RoundingMode.HALF_UP);
                r.fxSource = "PAPSS_FIRM_QUOTE";
            }
        } else {
            r.fxRate = BigDecimal.ONE;
            r.fxSource = "SAME_CURRENCY";
        }
        releaseHold(r);
        r.debitAmount = base.multiply(r.fxRate).setScale(2, RoundingMode.HALF_UP);
        if (r.debitAmount.signum() > 0) core.debit(r.id, "DEBIT", r.debitAccount, r.debitAmount, r.accountCurrency);
        BigDecimal feeInAcct = rates.convert(r.feeAmount, r.feeCurrency, r.accountCurrency);
        if (feeInAcct.signum() > 0) core.debit(r.id, "FEE", r.debitAccount, feeInAcct, r.accountCurrency);
        String payload = messages.build(r, r.messageType);
        r.networkRef = rail.send(r, r.messageType, payload);
        move(r, Action.RELEASE, Status.SUBMITTED, comment);
    }

    private void returnOrReject(TradeRequest r, Status target, Action action, String comment) {
        switch (r.status) {
            case PENDING_BRANCH_CHECKER -> { requireRole(Role.BRANCH_CHECKER, "Only the branch checker can act now."); requireBranch(r); }
            case PENDING_OPS_MAKER -> requireRole(Role.OPS_MAKER, "Only Central Operations can act now.");
            case PENDING_OPS_CHECKER -> requireRole(Role.OPS_CHECKER, "Only the Central Operations checker can act now.");
            case PENDING_FX -> throw new BusinessException("The FX deal is with Capital Market. They can reject the deal, which returns the request.");
            default -> throw new BusinessException("This request cannot be returned or rejected while it is " + label(r.status) + ".");
        }
        requireNotActed(r);
        releaseHold(r);
        cancelOpenDeals(r, comment);
        move(r, action, target, comment);
    }

    // ------------------------------------------------------------------ FX (Capital Market)

    private void createDeal(TradeRequest r) {
        FxDeal d = new FxDeal();
        d.requestId = r.id;
        d.branchCode = r.branchCode;
        d.customerName = r.customerName;
        d.buyCurrency = r.currency;
        d.sellCurrency = r.accountCurrency;
        d.buyAmount = debitBase(r);
        d.indicativeRate = rates.rate(r.currency, r.accountCurrency);
        d.status = DealStatus.REQUESTED;
        d.requestedAt = Instant.now();
        d.persist();
        d.reference = "FXD-" + String.format("%06d", d.id);
    }

    public boolean needsCapitalMarketDeal(TradeRequest r) {
        if (r.product == Product.FX) return true;
        return r.accountCurrency != null && !r.accountCurrency.equals(r.currency) && debitBase(r).signum() > 0 && r.route != Route.PAPSS;
    }

    @Transactional
    public FxDeal price(long dealId, BigDecimal interbankRate, Integer marginBps) {
        requireRole(Role.CM_MAKER, "Only a Capital Market maker can price a deal.");
        FxDeal d = FxDeal.findById(dealId);
        if (d == null) throw new BusinessException(404, "Deal not found.");
        boolean expired = d.status == DealStatus.PRICED && d.validUntil != null && d.validUntil.isBefore(Instant.now());
        if (d.status != DealStatus.REQUESTED && !expired) throw new BusinessException("This deal is " + d.status.name().toLowerCase() + " and cannot be priced again.");
        if (interbankRate == null || interbankRate.signum() <= 0) throw new BusinessException(400, "Enter the interbank rate.");
        int bps = marginBps == null ? 0 : marginBps;
        if (bps < 0 || bps > 500) throw new BusinessException(400, "The margin must be between 0 and 500 basis points.");
        BigDecimal ind = d.indicativeRate;
        if (ind != null && interbankRate.subtract(ind).abs().compareTo(ind.multiply(new BigDecimal("0.05"))) > 0) {
            throw new BusinessException(400, "The rate is more than 5% away from the market rate (" + ind.stripTrailingZeros().toPlainString() + "). Check it and try again.");
        }
        d.interbankRate = interbankRate;
        d.marginBps = bps;
        d.customerRate = interbankRate.multiply(BigDecimal.ONE.add(BigDecimal.valueOf(bps).movePointLeft(4))).setScale(8, RoundingMode.HALF_UP);
        d.sellAmount = d.buyAmount.multiply(d.customerRate).setScale(2, RoundingMode.HALF_UP);
        d.pricedBy = user.username();
        d.pricedAt = Instant.now();
        d.validUntil = d.pricedAt.plus(Duration.ofMinutes(30));
        d.status = DealStatus.PRICED;
        TradeRequest r = TradeRequest.findById(d.requestId);
        record(r, Action.FX_PRICED, r.status, r.status, "FX deal " + d.reference + " priced at " + d.customerRate.stripTrailingZeros().toPlainString() + " by " + user.username());
        return d;
    }

    @Transactional
    public FxDeal decideDeal(long dealId, boolean approve, String comment) {
        requireRole(Role.CM_CHECKER, "Only a Capital Market checker can approve a deal.");
        FxDeal d = FxDeal.findById(dealId);
        if (d == null) throw new BusinessException(404, "Deal not found.");
        if (d.status != DealStatus.PRICED) throw new BusinessException("Only a priced deal can be approved or rejected.");
        if (user.username().equals(d.pricedBy)) throw new BusinessException("You priced this deal, so another Capital Market checker must approve it.");
        TradeRequest r = TradeRequest.findById(d.requestId);
        if (approve && d.validUntil.isBefore(Instant.now())) throw new BusinessException("The price expired. The Capital Market maker must price it again.");
        if (!approve && (comment == null || comment.isBlank())) throw new BusinessException(400, "Give a reason for rejecting the deal.");
        d.decidedBy = user.username();
        d.decidedAt = Instant.now();
        d.comment = comment;
        if (approve) {
            d.status = DealStatus.BOOKED;
            if (r.product == Product.FX) {
                releaseHold(r);
                core.debit(r.id, "FX_SELL", r.debitAccount, d.sellAmount, d.sellCurrency);
                core.credit(r.id, "FX_BUY", detail(r, "creditAccount"), d.buyAmount, d.buyCurrency);
                r.fxRate = d.customerRate;
                r.fxSource = "CAPITAL_MARKET " + d.reference;
                r.debitAmount = d.sellAmount;
                move(r, Action.FX_BOOKED, Status.COMPLETED, "Deal " + d.reference + " booked at " + d.customerRate.stripTrailingZeros().toPlainString());
            } else {
                r.fxRate = d.customerRate;
                move(r, Action.FX_BOOKED, Status.PENDING_OPS_CHECKER, "Deal " + d.reference + " booked at " + d.customerRate.stripTrailingZeros().toPlainString());
            }
        } else {
            d.status = DealStatus.REJECTED;
            releaseHold(r);
            move(r, Action.FX_REJECTED, Status.RETURNED, "FX deal rejected: " + comment);
        }
        return d;
    }

    // ------------------------------------------------------------------ inward (SAD 3.3)

    public record InwardInput(Route rail, String senderName, String senderBankBic, String senderCountry, String beneficiaryAccount,
                              BigDecimal amount, String currency, String remittanceInfo) {}

    @Transactional
    public TradeRequest receiveInward(InwardInput in) {
        if (!user.has(Role.OPS_MAKER) && !user.has(Role.OPS_CHECKER)) throw new BusinessException(403, "Only Central Operations can simulate inward transfers.");
        if (in.amount() == null || in.amount().signum() <= 0) throw new BusinessException(400, "Enter an amount.");
        TradeRequest r = new TradeRequest();
        r.product = Product.INWARD_TRANSFER;
        r.eventType = "RECEIVE";
        r.direction = "INWARD";
        r.route = in.rail() == null ? Route.PAPSS : in.rail();
        r.messageType = "pacs.008";
        r.routeReason = "Received from " + r.route.name();
        r.counterpartyName = in.senderName();
        r.counterpartyBankBic = upper(in.senderBankBic());
        r.counterpartyCountry = upper(in.senderCountry());
        BankDirectory b = r.counterpartyBankBic == null ? null : BankDirectory.findById(r.counterpartyBankBic);
        r.counterpartyBankName = b == null ? null : b.bankName;
        if (r.counterpartyCountry == null && b != null) r.counterpartyCountry = b.country;
        r.counterpartyAccount = in.beneficiaryAccount();
        r.amount = in.amount();
        r.currency = upper(in.currency()) == null ? "EGP" : upper(in.currency());
        r.txnType = "NORMAL";
        ObjectNode det = mapper.createObjectNode();
        det.put("remittanceInfo", in.remittanceInfo());
        r.details = det.toString();
        r.createdBy = "papss-poller";
        r.createdAt = Instant.now();
        r.updatedAt = r.createdAt;
        r.uetr = UUID.randomUUID().toString();
        r.status = Status.EXCEPTION;
        r.persist();
        r.reference = referenceFor(r.product, r.id);
        r.endToEndId = "E2E" + r.id;
        storeInboundMessage(r, "pacs.008", "Inward transfer " + r.amount.toPlainString() + " " + r.currency + " from " + r.counterpartyName);

        var acct = core.inquiry(in.beneficiaryAccount());
        if (acct == null || !"ACTIVE".equals(acct.status())) {
            r.screeningNote = acct == null ? "Beneficiary account not found." : "Beneficiary account is " + acct.status().toLowerCase() + ".";
            storeInboundMessage(r, "pacs.002", "RJCT AC01/AC04: " + r.screeningNote);
            recordSystem(r, null, Status.RETURNED_TO_SENDER, "Account check failed, rejected back to " + r.route.name() + ": " + r.screeningNote);
            r.status = Status.RETURNED_TO_SENDER;
            return r;
        }
        r.debitAccount = acct.accountNo();
        r.customerName = acct.customerName();
        r.customerCif = acct.cif();
        r.branchCode = acct.branchCode();
        r.accountCurrency = acct.currency();
        runScreening(r);
        if ("HIT".equals(r.screeningStatus)) {
            core.credit(r.id, "SUSPENSE", null, r.amount, r.currency);
            recordSystem(r, null, Status.EXCEPTION, "Screening hit, funds parked in suspense: " + r.screeningNote);
            r.status = Status.EXCEPTION;
        } else {
            creditInward(r);
            recordSystem(r, null, Status.CREDITED, "Screening clear, credited straight through");
            r.status = Status.CREDITED;
        }
        return r;
    }

    private TradeRequest actInward(TradeRequest r, Action action, ActionInput in) {
        if (r.status == Status.EXCEPTION && action == Action.APPROVE) {
            requireRole(Role.OPS_MAKER, "Exceptions are reviewed by a Central Operations maker first.");
            requireNotActed(r);
            if (!"RELEASE".equals(in.decision()) && !"RETURN".equals(in.decision())) {
                throw new BusinessException(400, "Recommend either releasing the funds to the customer or returning them to the sender.");
            }
            setDetail(r, "opsDecision", in.decision());
            move(r, Action.APPROVE, Status.PENDING_OPS_CHECKER, "Recommends " + in.decision().toLowerCase() + (in.comment() == null ? "" : ": " + in.comment()));
        } else if (r.status == Status.PENDING_OPS_CHECKER && action == Action.APPROVE) {
            requireRole(Role.OPS_CHECKER, "Waiting for a Central Operations checker.");
            requireNotActed(r);
            if ("RELEASE".equals(detail(r, "opsDecision"))) {
                core.debit(r.id, "SUSPENSE_OUT", null, r.amount, r.currency);
                creditInward(r);
                move(r, Action.APPROVE, Status.CREDITED, in.comment());
            } else {
                core.debit(r.id, "SUSPENSE_OUT", null, r.amount, r.currency);
                storeOutbound(r, "pacs.004", "Return of " + r.amount.toPlainString() + " " + r.currency + " to " + r.counterpartyName + " (screening)");
                move(r, Action.APPROVE, Status.RETURNED_TO_SENDER, in.comment());
            }
        } else if (r.status == Status.PENDING_OPS_CHECKER && action == Action.RETURN) {
            requireRole(Role.OPS_CHECKER, "Waiting for a Central Operations checker.");
            requireNotActed(r);
            move(r, Action.RETURN, Status.EXCEPTION, in.comment());
        } else {
            throw new BusinessException("This action is not available on an inward transfer that is " + label(r.status) + ".");
        }
        return r;
    }

    private void creditInward(TradeRequest r) {
        BigDecimal amt = rates.convert(r.amount, r.currency, r.accountCurrency);
        r.fxRate = rates.rate(r.currency, r.accountCurrency);
        r.debitAmount = amt;
        core.credit(r.id, "CREDIT", r.debitAccount, amt, r.accountCurrency);
        storeOutbound(r, "pacs.002", "ACSC: credited " + amt.toPlainString() + " " + r.accountCurrency + " to " + r.debitAccount);
    }

    // ------------------------------------------------------------------ network status (called by NetworkSimulator)

    @Transactional
    public void applyNetworkStatus(long id, String outcome) {
        TradeRequest r = TradeRequest.findById(id);
        if (r == null || r.status != Status.SUBMITTED) return;
        String statusMsg = r.route == Route.PAPSS || r.messageType.startsWith("pacs") ? "pacs.002" : "ACK";
        switch (outcome) {
            case "ACCEPTED" -> {
                storeInboundMessage(r, statusMsg, statusMsg.equals("ACK") ? "ACK: message accepted by SWIFT" : "ACSC: settlement completed");
                recordSystem(r, Status.SUBMITTED, Status.ACCEPTED, r.route.name() + " confirmed: " + (statusMsg.equals("ACK") ? "ACK" : "pacs.002 ACSC"));
                r.status = Status.ACCEPTED;
            }
            case "REJECTED" -> {
                storeInboundMessage(r, statusMsg, "RJCT AC03: invalid creditor account");
                reverseDebit(r);
                recordSystem(r, Status.SUBMITTED, Status.REJECTED, r.route.name() + " rejected the payment (AC03). Debit and fee reversed automatically.");
                r.status = Status.REJECTED;
            }
            default -> {
                storeOutbound(r, "pacs.028", "Status request for " + r.endToEndId);
                recordSystem(r, Status.SUBMITTED, Status.INVESTIGATION, "No final status after status inquiry (pacs.028). Manual follow-up needed; no automatic reversal.");
                r.status = Status.INVESTIGATION;
            }
        }
        r.updatedAt = Instant.now();
    }

    // ------------------------------------------------------------------ what the current user may do

    public record AllowedAction(String action, String label, boolean needsComment, List<String> decisions) {}

    public List<AllowedAction> allowedActions(TradeRequest r) {
        List<AllowedAction> out = new ArrayList<>();
        if (blockedReason(r) != null) return out;
        boolean acted = actedInCycle(r);
        if ("INWARD".equals(r.direction)) {
            if (r.status == Status.EXCEPTION && user.has(Role.OPS_MAKER) && !acted) {
                out.add(new AllowedAction("APPROVE", "Recommend", false, List.of("RELEASE", "RETURN")));
            }
            if (r.status == Status.PENDING_OPS_CHECKER && user.has(Role.OPS_CHECKER) && !acted) {
                out.add(new AllowedAction("APPROVE", "Approve recommendation", false, List.of()));
                out.add(new AllowedAction("RETURN", "Send back to maker", true, List.of()));
            }
            return out;
        }
        switch (r.status) {
            case DRAFT, RETURNED -> {
                if (user.has(Role.BRANCH_MAKER) && sameBranch(r)) out.add(new AllowedAction("SUBMIT", "Submit for approval", false, List.of()));
            }
            case PENDING_BRANCH_CHECKER -> {
                if (user.has(Role.BRANCH_CHECKER) && sameBranch(r) && !acted) approvals(out, "Approve");
            }
            case PENDING_OPS_MAKER -> {
                if (user.has(Role.OPS_MAKER) && !acted) approvals(out, needsCapitalMarketDeal(r) ? "Approve and request FX deal" : "Approve");
            }
            case PENDING_OPS_CHECKER -> {
                if (user.has(Role.OPS_CHECKER) && !acted) approvals(out, "Authorize and send to " + r.route.name());
            }
            case INVESTIGATION -> {
                if (user.has(Role.OPS_CHECKER)) out.add(new AllowedAction("APPROVE", "Close investigation", true, List.of("CONFIRM_ACCEPTED", "CONFIRM_REJECTED")));
            }
            default -> { }
        }
        return out;
    }

    /** A plain sentence explaining why the user cannot act although their role normally could. */
    public String blockedReason(TradeRequest r) {
        Role needed = switch (r.status) {
            case PENDING_BRANCH_CHECKER -> Role.BRANCH_CHECKER;
            case PENDING_OPS_MAKER, EXCEPTION -> Role.OPS_MAKER;
            case PENDING_OPS_CHECKER -> Role.OPS_CHECKER;
            default -> null;
        };
        if (needed != null && user.has(needed) && actedInCycle(r)) {
            return "You already acted on this request, so a different " + roleLabel(needed) + " must take the next step.";
        }
        return null;
    }

    private static void approvals(List<AllowedAction> out, String approveLabel) {
        out.add(new AllowedAction("APPROVE", approveLabel, false, List.of()));
        out.add(new AllowedAction("RETURN", "Return to maker", true, List.of()));
        out.add(new AllowedAction("REJECT", "Reject", true, List.of()));
    }

    // ------------------------------------------------------------------ helpers

    private void validate(TradeRequest r) {
        List<String> errors = new ArrayList<>();
        if (r.debitAccount == null) errors.add("debit account");
        if (r.amount == null || r.amount.signum() <= 0) errors.add("amount");
        if (r.product != Product.FX) {
            if (r.counterpartyName == null) errors.add(r.product == Product.IDC ? "drawer (remitting party)" : "beneficiary name");
            if (r.counterpartyBankBic == null) errors.add(r.product == Product.IDC ? "remitting bank" : "beneficiary bank");
        }
        LocalDate today = LocalDate.now();
        switch (r.product) {
            case LC -> {
                LocalDate exp = date(r, "expiryDate"), ship = date(r, "latestShipmentDate");
                if (exp == null) errors.add("expiry date");
                else if (!exp.isAfter(today)) errors.add("an expiry date in the future");
                if (ship != null && exp != null && ship.isAfter(exp)) errors.add("a latest shipment date on or before expiry");
                if (blank(detail(r, "goodsDescription"))) errors.add("goods description");
                if (blank(detail(r, "documentsRequired"))) errors.add("documents required");
            }
            case LG -> {
                LocalDate exp = date(r, "expiryDate");
                if (exp == null) errors.add("expiry date");
                else if (!exp.isAfter(today)) errors.add("an expiry date in the future");
                if (blank(detail(r, "guaranteeType"))) errors.add("guarantee type");
            }
            case IDC -> {
                String terms = detail(r, "terms");
                if (!"DP".equals(terms) && !"DA".equals(terms)) errors.add("collection terms (D/P or D/A)");
                if ("DA".equals(terms) && date(r, "maturityDate") == null) errors.add("maturity date for D/A");
                if (blank(detail(r, "collectionRef"))) errors.add("remitting bank's collection reference");
            }
            case OUTWARD_TRANSFER -> {
                if (r.counterpartyAccount == null) errors.add("beneficiary account or IBAN");
                if (blank(detail(r, "purposeCode"))) errors.add("purpose of payment");
            }
            case FX -> {
                String credit = detail(r, "creditAccount");
                CustomerAccount ca = blank(credit) ? null : CustomerAccount.findById(credit);
                if (ca == null) errors.add("credit account");
                else {
                    if (!ca.currency.equals(r.currency)) errors.add("a credit account in " + r.currency);
                    if (r.accountCurrency != null && r.accountCurrency.equals(r.currency)) errors.add("a debit account in a different currency");
                }
            }
            default -> { }
        }
        if (!errors.isEmpty()) throw new BusinessException(400, "Please add " + String.join(", ", errors) + ".");
        CustomerAccount a = CustomerAccount.findById(r.debitAccount);
        if (!"ACTIVE".equals(a.accountStatus)) throw new BusinessException(400, "The debit account is " + a.accountStatus.toLowerCase() + ".");
        // Recalculate route and fee at submit with the latest rules and schedule
        var d = routing.decide(r.product, detail(r, "terms"), r.counterpartyBankBic, r.currency);
        r.route = d.route();
        r.routeReason = d.reason();
        r.messageType = d.messageType();
        var fee = fees.quote(r.product, r.route, r.amount, r.currency);
        r.feeAmount = fee.amount();
        r.feeCurrency = fee.currency();
    }

    private void runScreening(TradeRequest r) {
        List<String> parties = new ArrayList<>(Arrays.asList(r.customerName, r.counterpartyName));
        String applicant = detail(r, "beneficiaryAddress");
        if (!blank(applicant)) parties.add(applicant);
        var res = screening.screen("TRADE".equals(r.txnType), parties, Arrays.asList(r.counterpartyCountry));
        r.screeningStatus = res.hit() ? "HIT" : "CLEAR";
        r.screeningEngine = res.engine();
        r.screeningNote = res.note();
        r.screenedAt = Instant.now();
    }

    /** The amount that leaves the customer's account in the transaction currency (before the fee). */
    BigDecimal debitBase(TradeRequest r) {
        if (r.amount == null) return BigDecimal.ZERO;
        return switch (r.product) {
            case LC, LG -> {
                String m = detail(r, "marginPct");
                BigDecimal pct = blank(m) ? BigDecimal.ZERO : new BigDecimal(m);
                yield r.amount.multiply(pct).movePointLeft(2).setScale(2, RoundingMode.HALF_UP);
            }
            case IDC -> "DA".equals(detail(r, "terms")) ? BigDecimal.ZERO : r.amount;
            default -> r.amount;
        };
    }

    private BigDecimal holdFor(BigDecimal base, String ccy, String acctCcy, BigDecimal fee, String feeCcy) {
        if (acctCcy == null) return BigDecimal.ZERO;
        BigDecimal principal = rates.convert(base, ccy, acctCcy);
        if (!ccy.equals(acctCcy)) principal = principal.multiply(FX_BUFFER).setScale(2, RoundingMode.HALF_UP);
        BigDecimal f = fee == null ? BigDecimal.ZERO : rates.convert(fee, feeCcy, acctCcy);
        return principal.add(f);
    }

    private void releaseHold(TradeRequest r) {
        if (r.holdAmount != null && r.holdAmount.signum() > 0) {
            core.releaseHold(r.id, r.debitAccount, r.holdAmount, r.accountCurrency);
            r.holdAmount = BigDecimal.ZERO;
        }
    }

    private void reverseDebit(TradeRequest r) {
        if (r.debitAmount != null && r.debitAmount.signum() > 0) core.credit(r.id, "REVERSE", r.debitAccount, r.debitAmount, r.accountCurrency);
        BigDecimal feeInAcct = r.feeAmount == null ? BigDecimal.ZERO : rates.convert(r.feeAmount, r.feeCurrency, r.accountCurrency);
        if (feeInAcct.signum() > 0) core.credit(r.id, "FEE_REVERSE", r.debitAccount, feeInAcct, r.accountCurrency);
    }

    private void cancelOpenDeals(TradeRequest r, String comment) {
        List<FxDeal> open = FxDeal.list("requestId = ?1 and (status = ?2 or status = ?3)", r.id, DealStatus.REQUESTED, DealStatus.PRICED);
        for (FxDeal d : open) {
            d.status = DealStatus.CANCELLED;
            d.comment = "Request returned or rejected: " + comment;
        }
    }

    private void checkHash(TradeRequest r) {
        if (r.integrityHash != null && !r.integrityHash.equals(hash(r))) {
            throw new BusinessException("The payment details changed after submission (integrity check failed). Return the request so the chain can start again.");
        }
    }

    /** SAD SR-02: hash of the payment-critical fields. */
    static String hash(TradeRequest r) {
        String s = String.join("|", String.valueOf(r.product), nz(r.debitAccount), nz(r.counterpartyName), nz(r.counterpartyAccount),
                nz(r.counterpartyBankBic), r.amount == null ? "" : r.amount.stripTrailingZeros().toPlainString(), nz(r.currency), nz(r.details));
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private boolean actedInCycle(TradeRequest r) {
        List<WorkflowAction> actions = WorkflowAction.forRequest(r.id);
        int start = 0;
        for (int i = 0; i < actions.size(); i++) if ("SUBMIT".equals(actions.get(i).actionCode)) start = i;
        for (int i = start; i < actions.size(); i++) {
            WorkflowAction a = actions.get(i);
            if (user.username().equals(a.actor) && Set.of("SUBMIT", "APPROVE", "RETURN").contains(a.actionCode)) return true;
        }
        return false;
    }

    private void requireNotActed(TradeRequest r) {
        if (actedInCycle(r)) throw new BusinessException(403, "You already acted on this request. Each step must be done by a different person (four-eyes rule).");
    }

    private void requireRole(Role role, String message) {
        if (!user.has(role)) throw new BusinessException(403, message);
    }

    private void requireBranch(TradeRequest r) {
        if (!sameBranch(r)) throw new BusinessException(403, "This request belongs to branch " + r.branchCode + ".");
    }

    private boolean sameBranch(TradeRequest r) {
        return user.branchCode() == null || user.branchCode().equals(r.branchCode);
    }

    private TradeRequest load(long id) {
        TradeRequest r = TradeRequest.findById(id);
        if (r == null) throw new BusinessException(404, "Request not found.");
        if (user.isBranchUser() && !sameBranch(r)) throw new BusinessException(404, "Request not found.");
        return r;
    }

    private void move(TradeRequest r, Action action, Status to, String comment) {
        Status from = r.status;
        r.status = to;
        r.updatedAt = Instant.now();
        record(r, action, from, to, comment);
    }

    private void record(TradeRequest r, Action action, Status from, Status to, String comment) {
        WorkflowAction a = new WorkflowAction();
        a.requestId = r.id;
        a.actor = user.isAuthenticated() ? user.username() : "system";
        a.actorRole = user.isAuthenticated() ? primaryRole(action, from) : "SYSTEM";
        a.actionCode = action.name();
        a.fromStatus = from == null ? null : from.name();
        a.toStatus = to == null ? null : to.name();
        a.comment = comment;
        a.hashSeen = r.integrityHash;
        a.createdAt = Instant.now();
        a.persist();
    }

    private void recordSystem(TradeRequest r, Status from, Status to, String comment) {
        WorkflowAction a = new WorkflowAction();
        a.requestId = r.id;
        a.actor = "system";
        a.actorRole = "SYSTEM";
        a.actionCode = Action.SYSTEM.name();
        a.fromStatus = from == null ? null : from.name();
        a.toStatus = to == null ? null : to.name();
        a.comment = comment;
        a.createdAt = Instant.now();
        a.persist();
    }

    private String primaryRole(Action action, Status from) {
        if (from != null) {
            Role r = switch (from) {
                case DRAFT, RETURNED -> Role.BRANCH_MAKER;
                case PENDING_BRANCH_CHECKER -> Role.BRANCH_CHECKER;
                case PENDING_OPS_MAKER, EXCEPTION -> Role.OPS_MAKER;
                case PENDING_OPS_CHECKER, INVESTIGATION -> Role.OPS_CHECKER;
                case PENDING_FX -> action == Action.FX_PRICED ? Role.CM_MAKER : Role.CM_CHECKER;
                default -> null;
            };
            if (r != null && user.has(r)) return r.name();
        }
        return user.roles().isEmpty() ? "SYSTEM" : user.roles().iterator().next().name();
    }

    private void storeInboundMessage(TradeRequest r, String type, String payload) { storeMsg(r, type, "IN", payload); }
    private void storeOutbound(TradeRequest r, String type, String payload) { storeMsg(r, type, "OUT", payload); }

    private void storeMsg(TradeRequest r, String type, String dir, String payload) {
        RailMessage m = new RailMessage();
        m.requestId = r.id;
        m.rail = r.route == null ? "NONE" : r.route.name();
        m.messageType = type;
        m.direction = dir;
        m.payload = payload;
        m.msgStatus = "OK";
        m.createdAt = Instant.now();
        m.persist();
    }

    String detail(TradeRequest r, String field) {
        try {
            JsonNode n = mapper.readTree(r.details == null ? "{}" : r.details);
            return n.hasNonNull(field) ? n.get(field).asText() : null;
        } catch (Exception e) {
            return null;
        }
    }

    private void setDetail(TradeRequest r, String field, String value) {
        try {
            ObjectNode n = (ObjectNode) mapper.readTree(r.details == null ? "{}" : r.details);
            n.put(field, value);
            r.details = n.toString();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private LocalDate date(TradeRequest r, String f) {
        String v = detail(r, f);
        try { return blank(v) ? null : LocalDate.parse(v); } catch (Exception e) { return null; }
    }

    static String referenceFor(Product p, long id) {
        String prefix = switch (p) {
            case LC -> "ILC"; case LG -> "LG"; case IDC -> "IDC"; case OUTWARD_TRANSFER -> "OT"; case INWARD_TRANSFER -> "IT"; case FX -> "FX";
        };
        return prefix + LocalDate.now().getYear() + String.format("%06d", id);
    }

    static String eventTypeFor(Product p, String terms) {
        return switch (p) {
            case LC, LG -> "ISSUE";
            case IDC -> "DA".equals(terms) ? "ACCEPT" : "PAY";
            case OUTWARD_TRANSFER -> "SEND";
            case INWARD_TRANSFER -> "RECEIVE";
            case FX -> "SPOT";
        };
    }

    public static String label(Status s) { return s.name().toLowerCase().replace('_', ' '); }

    static String roleLabel(Role r) {
        return switch (r) {
            case BRANCH_MAKER -> "branch maker"; case BRANCH_CHECKER -> "branch checker";
            case OPS_MAKER -> "Central Operations maker"; case OPS_CHECKER -> "Central Operations checker";
            case CM_MAKER -> "Capital Market maker"; case CM_CHECKER -> "Capital Market checker";
            case FEES_MAKER -> "fees maker"; case FEES_CHECKER -> "fees checker";
        };
    }

    private static boolean blank(String s) { return s == null || s.isBlank(); }
    private static String nz(String s) { return s == null ? "" : s; }
    private static String blankToNull(String s) { return s == null || s.isBlank() ? null : s.trim(); }
    private static String upper(String s) { return s == null || s.isBlank() ? null : s.trim().toUpperCase(Locale.ROOT); }
}
