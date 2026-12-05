# Trade Portal – Functional Specification

Version 0.1 (draft for review) · 5 December 2026 · Source: *PAPSS Integration – Solution Architecture Document v1.0* (Suez Canal Bank, 07-Nov-2026) plus the assumptions in section 12.

## 1. Purpose and scope

The Trade Portal is one web application where branches, Central Operations, Capital Market (treasury FX desk) and Fees Management capture, approve and release trade-finance and cross-border transactions. Every transaction that carries a message or a payment ends on one of two rails, **PAPSS** or **SWIFT**, chosen by the routing rules in section 5.

In scope for this release:

| Product | Code | Events in this release |
|---|---|---|
| Import Letter of Credit | `LC` | Issue (with settlement on the same request) |
| Letter of Guarantee | `LG` | Issue |
| Import Documentary Collection | `IDC` | Register documents and pay (D/P) or accept (D/A) |
| Outward transfer | `OUTWARD_TRANSFER` | Send |
| Inward transfer | `INWARD_TRANSFER` | Receive, screen, credit or exception |
| FX deal | `FX` | Spot deal for a customer, and FX deals linked to any product above |

Out of scope: digital-channel initiation, amendments and claims on LC/LG (designed for, not built), export products, settlement and reconciliation (SAD section 12), PAPSSCARD and the African Currency Marketplace.

## 2. Roles

The SAD defines four roles. This portal keeps them and adds the roles the business asked for. The SAD's Ops Reviewer and Ops Authorizer become Central Operations Maker and Checker.

| Role | Code | Unit | Can do |
|---|---|---|---|
| Branch maker | `BRANCH_MAKER` | Branch | Capture any product, upload documents, see route and fee before submitting, correct returned requests |
| Branch checker | `BRANCH_CHECKER` | Branch | First approval, return or reject. Sees only own branch |
| Central ops maker | `OPS_MAKER` | Central Operations | Second review: documents, purpose, limits, route. Handles inward exceptions (first step) |
| Central ops checker | `OPS_CHECKER` | Central Operations | Final authorization and release to PAPSS or SWIFT. Releases or returns inward exceptions |
| Capital market maker | `CM_MAKER` | Treasury FX desk | Prices FX deals (rate, margin) |
| Capital market checker | `CM_CHECKER` | Treasury FX desk | Approves and books priced deals |
| Fees maker | `FEES_MAKER` | Fees Management | Proposes fee schedule changes |
| Fees checker | `FEES_CHECKER` | Fees Management | Approves or rejects fee schedule changes |

Rules (from SAD 3.1 and AD-08):

- **R-ROLE-1** Every action on a request must come from a different user. The backend enforces this, not only the screens. A user who holds two roles can act only once per request.
- **R-ROLE-2** Branch users see only their own branch's requests. Central, treasury and fees users see all branches.
- **R-ROLE-3** The same chain applies whatever the amount (SAD 3.1).
- **R-ROLE-4** Sign-in with MFA and a 15-minute idle timeout (SAD 6.7). The demo uses local users; production uses Keycloak OIDC federated with LDAP.

## 3. Common workflow

All outward products follow one status model, extended from SAD 6.1.

| Status | Meaning | Who acts next | Next statuses |
|---|---|---|---|
| `DRAFT` | Saved by the maker | Branch maker | `PENDING_BRANCH_CHECKER`, `BLOCKED` |
| `BLOCKED` | Screening hit or bank not allowed; hold released | nobody (final) | |
| `PENDING_BRANCH_CHECKER` | Screened clear, hold placed | Branch checker | `PENDING_OPS_MAKER`, `RETURNED`, `CANCELLED` |
| `PENDING_OPS_MAKER` | Waiting for Central Operations review | Ops maker | `PENDING_FX`, `PENDING_OPS_CHECKER`, `RETURNED`, `CANCELLED` |
| `PENDING_FX` | A linked FX deal must be booked before release | CM maker, CM checker | `PENDING_OPS_CHECKER` |
| `PENDING_OPS_CHECKER` | Waiting for final authorization | Ops checker | `SUBMITTED`, `RETURNED`, `CANCELLED` |
| `RETURNED` | Sent back to the maker for correction | Branch maker | `PENDING_BRANCH_CHECKER` (re-screened) |
| `CANCELLED` | Rejected by an approver; hold released | nobody (final) | |
| `SUBMITTED` | Customer debited, message sent to the rail | network | `ACCEPTED`, `REJECTED`, `INVESTIGATION` |
| `ACCEPTED` | Rail confirmed (pacs.002 ACSC, or SWIFT ACK) | nobody (final) | |
| `REJECTED` | Rail rejected; debit reversed automatically | nobody (final) | |
| `INVESTIGATION` | No final status after status inquiries | Ops | `ACCEPTED`, `REJECTED` |

Workflow rules:

- **R-WF-1 Screening at submit.** On submit the system checks the counterparty bank against the allowed bank list and screens both parties (Firco Continuity for transfers and FX, Firco Trade for LC, LG and IDC; SAD AD-05). A hit or a disallowed bank moves the request to `BLOCKED`.
- **R-WF-2 Funds control.** A hold for amount plus fee is placed at submit and released on block, cancel or return. The debit happens only at final authorization (SAD AD-06). LG issuance holds the cash margin instead of the full amount.
- **R-WF-3 Re-screen.** A screening result older than 24 hours is renewed before final authorization (SAD 6.2).
- **R-WF-4 Integrity.** At submit the system stores a SHA-256 hash of the payment-critical fields. Each approval records the hash it saw; release is refused if the hash changed (SAD SR-02). Fields are locked after submit; a correction goes through Return, which restarts the chain.
- **R-WF-5 No automatic reversal on timeout** (SAD AD-07). A rail rejection reverses the debit; a missing status leads to a status inquiry and then `INVESTIGATION`.
- **R-WF-6 Comments.** Return and reject need a comment. Every action, with user, role, comment and timestamp, is kept in the audit trail.

## 4. Product flows

### 4.1 Import Letter of Credit (LC)

Capture fields: applicant (customer, debit account), beneficiary (name, country, address), advising bank (BIC from the bank directory), amount and currency, tolerance %, expiry date and place, latest shipment date, port of loading and discharge, goods description, Incoterm, tenor (sight or usance days), documents required, partial shipments and transhipment allowed, confirmation instructions, cash margin %.

Flow: branch maker → branch checker → ops maker (checks UCP 600 terms, documents, margin) → [FX deal if the margin is debited from an account in another currency] → ops checker → issuance message.

Messages: LC issuance is always a **SWIFT MT700** to the advising bank (assumption A-03). The margin and fee are posted to Transact at authorization.

### 4.2 Letter of Guarantee (LG)

Capture fields: applicant, beneficiary, guarantee type (bid bond, performance, advance payment, financial), amount and currency, issue date, expiry date, claim period days, governing rules (URDG 758), wording reference, cash margin %, advising bank.

Flow: same chain as the LC. Message: **SWIFT MT760**. The hold covers the cash margin plus fee.

### 4.3 Import Documentary Collection (IDC)

The IDC flow from the earlier discussion was not available in writing. This flow follows URC 522 and the SAD chain (assumption A-04).

1. Documents arrive from the remitting bank. The branch maker registers the collection: remitting bank (BIC), drawer, drawee (customer), amount, currency, terms (**D/P** documents against payment, or **D/A** documents against acceptance with a maturity date), documents received, and the remitting bank's collection reference.
2. The branch checker approves.
3. The ops maker reviews the documents against the collection instruction.
4. If the debit account currency differs, the request waits for a booked FX deal.
5. The ops checker authorizes. For D/P the customer is debited and the proceeds are paid to the remitting bank. For D/A the acceptance is advised now and payment follows at maturity (maturity payment is out of scope for this build).
6. The payment is routed by section 5: **PAPSS pacs.008** or **SWIFT pacs.008 (MX)**. A D/A acceptance advice goes as **SWIFT MT412**.

### 4.4 Outward transfer

As in SAD 3.2, with the extra Central Operations step names. Capture fields: debit account, beneficiary name, account/IBAN, country, beneficiary bank (BIC), amount, currency, purpose code, charges (OUR, SHA, BEN), remittance information, transaction type (normal or trade, which picks the screening engine).

Route by section 5. PAPSS: **pacs.008** through the PAPSS middleware, with the firm FX quote taken from PAPSS at authorization (SAD 3.2 step 5); no treasury deal is needed. SWIFT: **pacs.008 (MX, CBPR+)**; the FX conversion comes from a Capital Market deal.

### 4.5 Inward transfer

As in SAD 3.3. The demo has a "simulate inward" tool for Central Operations.

1. Arrives from PAPSS (long-poll) or SWIFT. The account is checked; an invalid or closed account is rejected straight back.
2. Both parties are screened. A clear result credits the customer automatically (`CREDITED`).
3. A hit parks the funds in suspense (`EXCEPTION`). The ops maker recommends release or return; the ops checker decides (`CREDITED` or `RETURNED_TO_SENDER`, sent as pacs.004).

### 4.6 FX deals (Capital Market)

FX deals are created in two ways:

- **Linked deal.** Created automatically when a SWIFT-routed request debits an account in a currency other than the transaction currency. The request waits in `PENDING_FX` after the ops maker's review until the deal is booked.
- **Customer spot deal.** Captured by the branch maker as product `FX` (sell currency, buy currency, amount, debit and credit accounts). Chain: branch maker → branch checker → CM maker → CM checker. No rail message; the two legs are posted to Transact at booking.

Deal statuses: `REQUESTED` → `PRICED` (CM maker enters the interbank rate and margin in basis points; the customer rate is calculated) → `BOOKED` (CM checker approves) or `REJECTED`. A priced quote is valid for 30 minutes; after that the CM maker must re-price. The CM checker must not be the CM maker.

## 5. Routing rules

The route is calculated when the maker captures the request, shown live on the capture screen, and recalculated at submit and authorization.

| Order | Rule | Route |
|---|---|---|
| 1 | Product is LC or LG issuance, or an IDC D/A acceptance advice | SWIFT (MT700, MT760, MT412) |
| 2 | Counterparty bank is a PAPSS participant **and** its country is in Africa **and** the currency is an eligible African local currency (not USD, EUR, GBP, CNY, JPY, CHF) | PAPSS (pacs.008) |
| 3 | Anything else | SWIFT (pacs.008 MX) |

- Eligible currencies and PAPSS participants are reference data, maintained by Central Operations (bank directory).
- The screen shows the route, the reason for it and the message type.
- If PAPSS is unavailable, the transfer waits; it never falls back to SWIFT on its own (assumption A-08).

## 6. Fees

- **R-FEE-1** Fees come from a schedule keyed by product and route (SAD AD-10 generalised from "per corridor"). Each row has a fixed amount, a percentage, a minimum and a maximum, and a fee currency.
- **R-FEE-2** Fee = min(max, max(min, amount × percentage)) + fixed amount, converted into the fee currency if needed.
- **R-FEE-3** The fee is shown on the capture screen before submit and is held and posted with the debit.
- **R-FEE-4** Schedule changes follow maker-checker: the fees maker proposes a new row or change (`PENDING_APPROVAL`); the fees checker approves (the old row becomes `INACTIVE`) or rejects. The same person cannot do both.

## 7. Documents

PDF, PNG and JPEG, up to 5 MB each, virus-scanned, linked to the request and read-only after submit (SAD 6.3). The demo stores files in the database; production stores them in Nutanix Objects through the S3 API.

## 8. Screens

| # | Screen | Roles |
|---|---|---|
| S1 | Sign in | all |
| S2 | My work queue (dashboard): counts by status, items waiting for me | all |
| S3 | New request: product picker, product form, live route, fee and FX cards, documents | Branch maker |
| S4 | Requests list: search and filter by product, status, route, branch | all except fees |
| S5 | Request detail: summary, parties, product terms, route, fee, FX, screening, documents, messages, audit timeline, action bar | all except fees |
| S6 | FX desk: deals to price and to approve, pricing form | CM maker, CM checker |
| S7 | Fee schedule: active rows, proposed changes, approve or reject | Fees maker, Fees checker |
| S8 | Inward transfers and exceptions, simulate inward | Ops maker, Ops checker |
| S9 | Bank directory and routing reference | Central ops (read for others) |

## 9. Integration (adapters)

Every external system sits behind an interface, so the demo runs with mocks and production swaps the implementation without changing the workflow.

| Adapter | Production target (SAD) | Demo behaviour |
|---|---|---|
| Core banking | Temenos Transact through IRIS (hold, release, debit, credit, reverse) | Accounts table with balances and holds |
| Screening | Firco Continuity / Firco Trade | Names containing "SANCTION" are hits |
| PAPSS gateway | PAPSS middleware (pacs.008, pacs.002, pacs.028, quote) | Builds the message, stores it, returns ACSC after a few seconds; beneficiary names containing "REJECT" are rejected |
| SWIFT gateway | SWIFT Alliance (MT7xx, MX) | Builds the message text, stores it, returns an ACK the same way |
| Identity | Keycloak OIDC + LDAP | Local demo users, bearer token |

## 10. Data model (database-neutral)

`trade_request`, `workflow_action`, `fx_deal`, `fee_schedule`, `bank_directory`, `customer_account`, `core_posting`, `outbound_message`, `document_ref`, `app_user`. Each request keeps the end-to-end ID, UETR, core references and integrity hash. Product-specific terms are stored as a JSON document column so new products do not need schema changes. The schema is defined once in Liquibase with portable types and runs on PostgreSQL, Oracle, MySQL and SQL Server.

## 11. Non-functional requirements

Carried from SAD section 9: 99.9 % availability, 500–5,000 requests a day sized for 15,000, pages under 3 seconds, idempotent postings, full audit trail kept online 1 year and archived 5 years, TLS 1.2+.

## 12. Assumptions to confirm

| ID | Assumption | Why |
|---|---|---|
| A-01 | Central ops maker = SAD Ops Reviewer; central ops checker = SAD Ops Authorizer. | Matches the SAD chain. |
| A-02 | Capital Market is the treasury FX desk: maker prices, checker approves and books. | Business asked for CM maker/checker; the SAD has only a PAPSS quote. |
| A-03 | LC and LG issuance always go by SWIFT (MT700, MT760); PAPSS carries payments only. | PAPSS is a payment rail with no trade instrument messages. |
| A-04 | IDC follows URC 522 with D/P and D/A; the earlier IDC flow was not available in writing. | Needs your IDC flow to confirm. |
| A-05 | PAPSS route = PAPSS participant + African country + African local currency; else SWIFT. | No routing rules in the SAD. |
| A-06 | SWIFT payments use ISO 20022 MX (pacs.008, CBPR+); trade messages stay MT. | MT payments retired for cross-border in Nov 2025. |
| A-07 | Fees management has its own maker and checker; fees keyed by product and route. | Generalises SAD AD-10. |
| A-08 | No automatic fallback from PAPSS to SWIFT when PAPSS is down. | Avoids double payment; ops decide. |
| A-09 | PAPSS transfers use the PAPSS firm quote; SWIFT conversions use a Capital Market deal. | SAD 3.2 step 5. |
| A-10 | Temenos, Firco, Keycloak and OpenShift stay the production targets; the demo mocks them. | SAD decisions. |
| A-11 | Demo stores documents in the database. Production uses S3. | Keeps the demo self-contained. |
