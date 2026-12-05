#!/usr/bin/env bash
# End-to-end API walk through every role. Usage: scripts/api-smoke.sh [base-url]
set -euo pipefail
B=${1:-http://localhost:8080}
login() { curl -sf -X POST "$B/api/auth/login" -H 'Content-Type: application/json' -d "{\"username\":\"$1\",\"password\":\"demo\"}" | jq -r .token; }
call() { local tok=$1 method=$2 path=$3 body=${4:-}; if [ -n "$body" ]; then curl -s -X "$method" "$B$path" -H "Authorization: Bearer $tok" -H 'Content-Type: application/json' -d "$body"; else curl -s -X "$method" "$B$path" -H "Authorization: Bearer $tok"; fi; }
status() { call "$1" GET "/api/requests/$2" | jq -r .request.status; }
expect() { if [ "$1" != "$2" ]; then echo "FAIL: expected $2, got $1 ($3)"; exit 1; else echo "ok   $3 -> $1"; fi; }

BM=$(login bm1); BC=$(login bc1); OM=$(login om1); OC=$(login oc1); CM=$(login cm1); CC=$(login cc1); OPS2=$(login ops2)

echo "== Outward transfer, PAPSS (NGN to Ecobank Nigeria), EGP account: PAPSS firm quote, no treasury deal"
ID=$(call $BM POST /api/requests '{"product":"OUTWARD_TRANSFER","debitAccount":"0010012345001","counterpartyName":"Lagos Agro Ltd","counterpartyAccount":"0123456789","counterpartyBankBic":"ECOCNGLA","amount":2500000,"currency":"NGN","details":{"purposeCode":"GDDS","charges":"SHA","remittanceInfo":"INV 2026-881"}}' | jq -r .id)
printf '%%PDF-1.4\n%% invoice\n%%%%EOF\n' > /tmp/smoke-invoice.pdf
DOC=$(curl -s -X POST "$B/api/requests/$ID/documents" -H "Authorization: Bearer $BM" -F "file=@/tmp/smoke-invoice.pdf;type=application/pdf" | jq -r .id)
SIZE=$(curl -s "$B/api/requests/$ID/documents/$DOC" -H "Authorization: Bearer $BM" | wc -c); [ "$SIZE" -gt 10 ] && echo "ok   document stored and read back ($SIZE bytes)" || { echo "FAIL: document"; exit 1; }
call $BM POST /api/requests/$ID/actions '{"action":"SUBMIT"}' >/dev/null; expect "$(status $BM $ID)" PENDING_BRANCH_CHECKER "submit"
R=$(call $BM POST /api/requests/$ID/actions '{"action":"APPROVE"}'); echo "     maker approving own request: $(echo $R | jq -r .message)"
call $BC POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null; expect "$(status $BC $ID)" PENDING_OPS_MAKER "branch checker"
call $OPS2 POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null; expect "$(status $OM $ID)" PENDING_OPS_CHECKER "ops maker (ops2)"
R=$(call $OPS2 POST /api/requests/$ID/actions '{"action":"APPROVE"}'); echo "     ops2 authorizing too: $(echo $R | jq -r .message)"
call $OC POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null; expect "$(status $OC $ID)" SUBMITTED "ops checker release"
sleep 7; expect "$(status $OC $ID)" ACCEPTED "PAPSS pacs.002"
call $OC GET /api/requests/$ID | jq -c '{route:.request.route,msg:.request.messageType,fx:.fields.fxSource,rate:.fields.fxRate,debit:.fields.debitAmount,fee:.fields.feeAmount}'

echo "== LC via SWIFT MT700, USD from EGP account: Capital Market deal for the margin"
ID=$(call $BM POST /api/requests '{"product":"LC","debitAccount":"0010012345001","counterpartyName":"Hamburg Machinery GmbH","counterpartyBankBic":"DEUTDEFF","amount":400000,"currency":"USD","details":{"expiryDate":"2027-06-30","expiryPlace":"Hamburg","latestShipmentDate":"2027-05-31","goodsDescription":"Packaging line model PX-200","documentsRequired":"Commercial invoice; Bill of lading; Certificate of origin","incoterm":"CIF","tenor":"SIGHT","tolerancePct":"5","marginPct":"20","partialShipments":false,"transhipment":true,"confirmation":"Without"}}' | jq -r .id)
call $BM POST /api/requests/$ID/actions '{"action":"SUBMIT"}' >/dev/null; expect "$(status $BM $ID)" PENDING_BRANCH_CHECKER "submit"
call $BC POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null
call $OM POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null; expect "$(status $OM $ID)" PENDING_FX "ops maker -> FX"
DEAL=$(call $CM GET '/api/fx/deals?status=REQUESTED' | jq -r "[.[]|select(.requestId==$ID)][0].id")
call $CM POST /api/fx/deals/$DEAL/price '{"interbankRate":48.55,"marginBps":30}' | jq -c '{status,customerRate,sellAmount}'
R=$(call $CM POST /api/fx/deals/$DEAL/approve '{}'); echo "     cm maker approving own price: $(echo $R | jq -r .message)"
call $CC POST /api/fx/deals/$DEAL/approve '{}' >/dev/null; expect "$(status $OC $ID)" PENDING_OPS_CHECKER "deal booked"
call $OC POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null; expect "$(status $OC $ID)" SUBMITTED "release MT700"
sleep 7; expect "$(status $OC $ID)" ACCEPTED "SWIFT ACK"

echo "== IDC D/P via PAPSS (KES to KCB)"
ID=$(call $BM POST /api/requests '{"product":"IDC","debitAccount":"0010067890001","counterpartyName":"Nairobi Tea Exporters","counterpartyBankBic":"KCBLKENX","amount":1500000,"currency":"KES","details":{"terms":"DP","collectionRef":"KCB/COL/7781","documentsReceived":"Invoice, B/L, Packing list"}}' | jq -r .id)
call $BM POST /api/requests/$ID/actions '{"action":"SUBMIT"}' >/dev/null
call $BC POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null
call $OM POST /api/requests/$ID/actions '{"action":"RETURN","comment":"Bill of lading copy is missing"}' >/dev/null; expect "$(status $BM $ID)" RETURNED "ops maker return"
call $BM POST /api/requests/$ID/actions '{"action":"SUBMIT"}' >/dev/null; expect "$(status $BM $ID)" PENDING_BRANCH_CHECKER "resubmit"
call $BC POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null
call $OM POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null
call $OC POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null; expect "$(status $OC $ID)" SUBMITTED "release IDC payment"

echo "== Screening hit is blocked"
ID=$(call $BM POST /api/requests '{"product":"OUTWARD_TRANSFER","debitAccount":"0010012345002","counterpartyName":"Sanction Test Trading","counterpartyAccount":"99","counterpartyBankBic":"CHASUS33","amount":1000,"currency":"USD","details":{"purposeCode":"GDDS"}}' | jq -r .id)
call $BM POST /api/requests/$ID/actions '{"action":"SUBMIT"}' >/dev/null; expect "$(status $BM $ID)" BLOCKED "screening hit"

echo "== Rail rejection reverses the debit"
ID=$(call $BM POST /api/requests '{"product":"OUTWARD_TRANSFER","debitAccount":"0010012345002","counterpartyName":"Reject Me Inc","counterpartyAccount":"99","counterpartyBankBic":"CHASUS33","amount":1000,"currency":"USD","details":{"purposeCode":"GDDS"}}' | jq -r .id)
call $BM POST /api/requests/$ID/actions '{"action":"SUBMIT"}' >/dev/null
call $BC POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null
call $OM POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null
call $OC POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null
sleep 7; expect "$(status $OC $ID)" REJECTED "rail reject"
call $OC GET /api/requests/$ID | jq -c '[.postings[]|.operation]'

echo "== Inward with screening hit -> exception -> release"
ID=$(call $OM POST /api/inward/simulate '{"rail":"PAPSS","senderName":"Sanction Watch Co","senderBankBic":"GTBINGLA","senderCountry":"NG","beneficiaryAccount":"0010012345001","amount":900000,"currency":"NGN","remittanceInfo":"Payment for cotton"}' | jq -r .id)
expect "$(status $OM $ID)" EXCEPTION "inward hit"
call $OM POST /api/requests/$ID/actions '{"action":"APPROVE","decision":"RELEASE","comment":"False positive, different person"}' >/dev/null
call $OC POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null; expect "$(status $OC $ID)" CREDITED "released"
ID=$(call $OM POST /api/inward/simulate '{"rail":"PAPSS","senderName":"Accra Cocoa","senderBankBic":"GHCBGHAC","beneficiaryAccount":"0010067890001","amount":50000,"currency":"GHS"}' | jq -r .id)
expect "$(status $OM $ID)" CREDITED "inward clear straight through"

echo "== Spot FX deal for a customer"
ID=$(call $BM POST /api/requests '{"product":"FX","debitAccount":"0010012345001","amount":20000,"currency":"USD","details":{"creditAccount":"0010012345002"}}' | jq -r .id)
call $BM POST /api/requests/$ID/actions '{"action":"SUBMIT"}' >/dev/null
call $BC POST /api/requests/$ID/actions '{"action":"APPROVE"}' >/dev/null; expect "$(status $BC $ID)" PENDING_FX "branch checker -> FX"
DEAL=$(call $CM GET '/api/fx/deals?status=REQUESTED' | jq -r "[.[]|select(.requestId==$ID)][0].id")
call $CM POST /api/fx/deals/$DEAL/price '{"interbankRate":48.6,"marginBps":25}' >/dev/null
call $CC POST /api/fx/deals/$DEAL/approve '{}' >/dev/null; expect "$(status $BC $ID)" COMPLETED "FX booked"
echo "ALL CHECKS PASSED"
