package com.bank.trade.adapter;

import com.bank.trade.domain.TradeRequest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

/** Builds simplified, human-readable versions of the rail messages for the demo and the audit view. */
@ApplicationScoped
public class MessageBuilder {
    @Inject ObjectMapper mapper;
    private static final String OUR_BIC = "SUCAEGCXXXX";

    public String build(TradeRequest r, String messageType) {
        JsonNode d = details(r);
        return switch (messageType) {
            case "MT700" -> mt700(r, d);
            case "MT760" -> mt760(r, d);
            case "MT412" -> mt412(r, d);
            default -> pacs008(r, d, messageType);
        };
    }

    private JsonNode details(TradeRequest r) {
        try {
            return r.details == null ? mapper.createObjectNode() : mapper.readTree(r.details);
        } catch (Exception e) {
            return mapper.createObjectNode();
        }
    }

    private static String t(JsonNode d, String f) { return d.hasNonNull(f) ? d.get(f).asText() : ""; }

    private static String yymmdd(String iso) {
        if (iso == null || iso.isBlank()) return "";
        try { return LocalDate.parse(iso).format(DateTimeFormatter.ofPattern("yyMMdd")); } catch (Exception e) { return iso; }
    }

    private String header(String mt, TradeRequest r) {
        return "{1:F01" + OUR_BIC + "0000000000}{2:I" + mt.substring(2) + r.counterpartyBankBic + "XXXXN}{4:\n";
    }

    private String mt700(TradeRequest r, JsonNode d) {
        String today = LocalDate.now(ZoneOffset.UTC).format(DateTimeFormatter.ofPattern("yyMMdd"));
        return header("MT700", r)
                + ":27:1/1\n:40A:IRREVOCABLE\n:20:" + r.reference + "\n:31C:" + today + "\n"
                + ":40E:UCP LATEST VERSION\n:31D:" + yymmdd(t(d, "expiryDate")) + t(d, "expiryPlace").toUpperCase() + "\n"
                + ":50:" + r.customerName + "\n:59:" + r.counterpartyName + "\n"
                + ":32B:" + r.currency + r.amount.toPlainString().replace('.', ',') + "\n"
                + ":39A:" + t(d, "tolerancePct") + "/" + t(d, "tolerancePct") + "\n"
                + ":41D:ANY BANK BY " + ("SIGHT".equals(t(d, "tenor")) ? "PAYMENT" : "DEF PAYMENT") + "\n"
                + ":43P:" + ("true".equals(t(d, "partialShipments")) ? "ALLOWED" : "NOT ALLOWED") + "\n"
                + ":43T:" + ("true".equals(t(d, "transhipment")) ? "ALLOWED" : "NOT ALLOWED") + "\n"
                + ":44E:" + t(d, "portOfLoading") + "\n:44F:" + t(d, "portOfDischarge") + "\n"
                + ":44C:" + yymmdd(t(d, "latestShipmentDate")) + "\n"
                + ":45A:" + t(d, "goodsDescription") + " " + t(d, "incoterm") + "\n"
                + ":46A:" + t(d, "documentsRequired") + "\n"
                + ":49:" + t(d, "confirmation").toUpperCase() + "\n-}";
    }

    private String mt760(TradeRequest r, JsonNode d) {
        return header("MT760", r)
                + ":15A:\n:27:1/1\n:22A:ISSU\n:15B:\n:20:" + r.reference + "\n"
                + ":22D:" + t(d, "guaranteeType") + "\n:40D:" + t(d, "rules") + "\n"
                + ":23F:FIXEDATE\n:31E:" + yymmdd(t(d, "expiryDate")) + "\n"
                + ":50:" + r.customerName + "\n:59:" + r.counterpartyName + "\n"
                + ":32B:" + r.currency + r.amount.toPlainString().replace('.', ',') + "\n"
                + ":77U:" + t(d, "wordingReference") + "\n-}";
    }

    private String mt412(TradeRequest r, JsonNode d) {
        return header("MT412", r)
                + ":20:" + r.reference + "\n:21:" + t(d, "collectionRef") + "\n"
                + ":32A:" + yymmdd(t(d, "maturityDate")) + r.currency + r.amount.toPlainString().replace('.', ',') + "\n"
                + ":72:/ACCEPTED/ BY DRAWEE " + r.customerName + "\n-}";
    }

    private String pacs008(TradeRequest r, JsonNode d, String type) {
        try {
            var root = mapper.createObjectNode();
            root.put("messageType", type);
            var grp = root.putObject("GrpHdr");
            grp.put("MsgId", r.reference);
            grp.put("CreDtTm", java.time.Instant.now().toString());
            grp.put("NbOfTxs", 1);
            grp.put("SttlmMtd", r.route != null && r.route.name().equals("PAPSS") ? "CLRG" : "INDA");
            var tx = root.putObject("CdtTrfTxInf");
            var pmtId = tx.putObject("PmtId");
            pmtId.put("InstrId", r.reference);
            pmtId.put("EndToEndId", r.endToEndId);
            pmtId.put("UETR", r.uetr);
            var amt = tx.putObject("IntrBkSttlmAmt");
            amt.put("Ccy", r.currency);
            amt.put("value", r.amount);
            tx.put("ChrgBr", t(d, "charges").isEmpty() ? "SHAR" : switch (t(d, "charges")) {
                case "OUR" -> "DEBT"; case "BEN" -> "CRED"; default -> "SHAR"; });
            tx.putObject("Dbtr").put("Nm", r.customerName);
            tx.putObject("DbtrAcct").put("Id", r.debitAccount);
            tx.putObject("DbtrAgt").put("BICFI", OUR_BIC);
            tx.putObject("CdtrAgt").put("BICFI", r.counterpartyBankBic);
            tx.putObject("Cdtr").put("Nm", r.counterpartyName);
            tx.putObject("CdtrAcct").put("Id", r.counterpartyAccount);
            if (!t(d, "purposeCode").isEmpty()) tx.putObject("Purp").put("Cd", t(d, "purposeCode"));
            String ustrd = !t(d, "remittanceInfo").isEmpty() ? t(d, "remittanceInfo")
                    : !t(d, "collectionRef").isEmpty() ? "COLLECTION " + t(d, "collectionRef") : r.reference;
            tx.putObject("RmtInf").put("Ustrd", ustrd);
            return mapper.writerWithDefaultPrettyPrinter().writeValueAsString(root);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
