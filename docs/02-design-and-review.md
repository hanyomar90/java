# Trade Portal – Design, Design Review and Usability Walkthrough

Version 0.1 · 5 December 2026 · Companion to [01-functional-specification.md](01-functional-specification.md)

## 1. Architecture

```
 Branches, Central Ops, Capital Market, Fees
            │  HTTPS (WAF / load balancer)
            ▼
 ┌──────────────────────────────┐      ┌──────────────────────────┐
 │ Angular SPA (static files)   │ ───▶ │ Quarkus backend  /api/*  │
 └──────────────────────────────┘      │  workflow + SoD rules     │
                                       │  routing, fees, FX        │
                                       │  Liquibase schema         │
                                       └─────┬──────┬──────┬──────┘
                                             │      │      │  adapters (mocked in the demo)
                       ┌─────────────────────┘      │      └──────────────────────┐
                       ▼                            ▼                             ▼
            Core banking (Temenos IRIS)   Screening (Firco)        Rails: PAPSS middleware / SWIFT
                       │
                       ▼
        Oracle · PostgreSQL · MySQL · SQL Server (one schema, chosen per deployment)
```

- **Backend:** Quarkus 3.40 (Java 21), REST + Jackson, Hibernate ORM with Panache, Liquibase, scheduler for the status poller. All business rules live in `WorkflowService`, so the API cannot bypass them (SAD AD-08).
- **Adapters:** `CoreBankingAdapter`, `ScreeningAdapter`, `RailGateway` and `MarketRates` are interfaces. The demo ships mock implementations; production adds Temenos IRIS, Firco and PAPSS/SWIFT implementations without touching the workflow.
- **Database neutrality:** one Liquibase changelog with generic types; identity keys; no reserved words; dates stored as UTC `TIMESTAMP`; JSON product terms in a `CLOB`; binary documents as `BYTEA` on PostgreSQL and `BLOB` elsewhere. The engine is picked at build time with a Quarkus profile (`postgres` default, `oracle`, `mysql`, `mssql`).

### 1.1 SPA or SSR: recommendation

**Build it as a single-page application (SPA). Do not use server-side rendering.**

| Factor | Why it points to SPA |
|---|---|
| Audience | Internal staff who are always signed in. SSR's main gains, search-engine indexing and a faster first paint for anonymous visitors, do not apply. |
| Interaction | Heavy forms, live route/fee/FX preview, queues that refresh. These run in the browser either way, so SSR adds a hydration step for no benefit. |
| Security | An SPA is static files behind the WAF. SSR needs a Node.js server in the application zone that handles session tokens and calls the API, which is another component to harden, patch and pen-test (SAD section 10). |
| Operations | Static files can be served by the Quarkus app itself (as in this build) or by any web server on OpenShift. No extra runtime, no extra scaling unit. |
| Performance target | Pages under 3 seconds (SAD NFR). The initial bundle is 84 kB compressed and each screen is lazy-loaded (1–7 kB), well within target on a bank LAN. |

Revisit SSR only if the portal is later opened to corporate customers on the internet, where first-load time on slow links matters.

### 1.2 Frontend structure

Angular 22, standalone components, signals, zoneless change detection, lazy-loaded routes, one design-system stylesheet with no external fonts (works on an isolated network).

| Route | Screen | Roles |
|---|---|---|
| `/login` | Sign in (user, password, one-time code) | all |
| `/` | My work: tiles by status, "Waiting for me" queue, recent activity | all |
| `/requests/new`, `/requests/:id/edit` | Capture: product picker, product form, live "Before you submit" panel (rail, fee, FX, hold, approval chain) | Branch maker |
| `/requests` | Search and filter | all except fees |
| `/requests/:id` | Detail: progress stepper, decision panel, parties, money, terms, compliance, documents, audit trail, rail messages, core postings | all except fees |
| `/fx` | FX desk: to price, to approve, recent deals | Capital market |
| `/fees` | Fee schedule: pending changes, active fees, history | Fees |
| `/inward` | Inward exceptions, all inward, simulate inward (demo) | Central ops |
| `/reference` | Routing rules, bank directory, allowed bank list, rates | all |

## 2. Design principles used

1. **One queue per person.** Everyone lands on "My work", which lists only the items they can act on now, with the action as the button label.
2. **Say what will happen before it happens.** The capture screen shows the rail, the reason for it, the fee and how it is calculated, whether FX is needed and who prices it, the hold, and the approval chain, all before submit.
3. **Explain refusals in plain words.** When a user cannot act, the page says why ("You already acted on this request, so a different Central Operations checker must take the next step"). Validation lists every missing field in one sentence.
4. **The stepper is the status.** Each request shows its chain with done, current and stopped steps, so nobody has to decode a status code.
5. **Money is always shown with its currency,** amounts in tabular figures, and every debit traceable to a core posting.
6. **Same look for the same thing:** PAPSS is always green, SWIFT always blue, status chips use one colour family per meaning (good, warning, bad, in progress).

## 3. Design review

The review walked every screen as each role, against the spec and the SAD. Findings and what was done:

| # | Screen | Finding | Severity | Resolution |
|---|---|---|---|---|
| DR-01 | Capture | Submit and Save buttons were only at the bottom of a long LC form; the sticky footer covered fields. | High | Buttons moved into the always-visible "Before you submit" panel; the bottom bar is no longer sticky. |
| DR-02 | Capture | Large amounts were hard to read while typing (2500000). | Medium | Formatted amount with currency shown under the field. |
| DR-03 | Detail | Product terms were in alphabetical order, not the order of the form. | Medium | Terms shown in capture-form order. |
| DR-04 | Detail | Coded values (GDDS, SHA, SIGHT, DP) shown raw. | Medium | Readable labels ("Goods (trade)", "SHA · shared"). |
| DR-05 | Detail | Inward transfers showed "customer → sender" and an empty fee. | Medium | Inward header reads sender → customer; fee hidden when there is none; "Credit account" label. |
| DR-06 | Detail | Pricing an FX deal appeared as a generic "System" entry in the audit trail. | Low | New audit action "FX deal priced". |
| DR-07 | Detail | Two core postings could share a reference (SUSPENSE and SUSPENSE_OUT). | Medium | References now carry the full operation code. |
| DR-08 | Detail | A user with two ops roles saw no explanation after their first step. | High | Info note explains the four-eyes rule instead of showing nothing. |
| DR-09 | Shell | The navigation column did not reach the bottom on long pages. | Low | Layout background extends the navigation colour. |
| DR-10 | Inward | Sender country was empty when the sender bank was known. | Low | Country taken from the bank directory. |
| DR-11 | Form | Product-specific inputs had no `name` attribute in the DOM, which breaks password managers, autofill and testing tools. | Medium | Attribute now rendered. |

Open design points for your review (not changed):

- **DP-1** Fee is always charged in EGP. If corridors need fees in USD or local currency, the schedule already supports a fee currency per line.
- **DP-2** The FX hold uses a 2 % buffer over the indicative rate. Treasury may prefer a different buffer or a firm rate at capture.
- **DP-3** The demo sign-in lists users for testing. Remove the list for production (it is served by `/api/auth/demo-users`).
- **DP-4** Arabic and right-to-left layout are not built yet.

## 4. Usability walkthrough by role

A scripted browser run (`e2e/walkthrough.cjs`, Chromium) drove a full cycle through every role with no console errors and no server errors. Screenshots are in `docs/screenshots/`.

| Role | Tasks done in the browser | Result | Notes |
|---|---|---|---|
| Branch maker (bm1) | Capture a PAPSS transfer with a document; capture an LC; capture an IDC; correct a returned IDC; capture a transfer that is blocked by screening | Pass | Live panel showed PAPSS vs SWIFT and the reason each time. Returned request shows the returner's comment at the top of the form. |
| Branch checker (bc1) | Approve from the queue | Pass | One click from "My work" to the decision panel. |
| Central ops maker (om1, ops2) | Approve; return the IDC with a comment; recommend release of an inward exception | Pass | Button says "Approve and request FX deal" when Capital Market is needed. |
| Central ops maker + checker (ops2) | Try to authorize after reviewing | Pass (blocked) | Plain-language note, no buttons. Backend refuses the call too (403). |
| Central ops checker (oc1) | Authorize to PAPSS; authorize LC to SWIFT MT700; approve inward release | Pass | Hint before authorizing states the debit, fee and message that will be sent. Page refreshes itself until the network confirms. |
| Capital market maker (cm1) | Price the LC margin deal | Pass | Customer rate and amount calculated live from rate and margin. |
| Capital market checker (cc1) | Approve and book | Pass | Cannot approve own price (message shown). |
| Fees maker (fm1) | Propose a new PAPSS minimum | Pass | Shows the current terms next to the proposal. |
| Fees checker (fc1) | Approve the change | Pass | Old line moves to History automatically. |

Edge cases also checked through the API smoke test (`scripts/api-smoke.sh`): network rejection reverses debit and fee automatically; spot FX deal completes with both legs posted; inward clear transfer is credited straight through; inward to a closed account is rejected back.

## 5. Database engine test

The same build was run against all four engines in containers, with the schema created from scratch by Liquibase and the full API smoke test (every product, every role, documents, FX, inward, rejection) run against each.

| Engine | Version tested | Schema created | Smoke test |
|---|---|---|---|
| PostgreSQL | 16.15 | Yes | Pass (plus 14 automated tests and the browser walkthrough) |
| Oracle | 23ai Free | Yes | Pass |
| MySQL | 8.4 | Yes | Pass |
| SQL Server | 2022 | Yes | Pass |

Two engine-specific issues were found and fixed during this test: PostgreSQL mapped `BLOB` to large-object OIDs (now `BYTEA`), and Oracle could not read `Instant` from a plain `TIMESTAMP` (Hibernate now stores instants as UTC `TIMESTAMP` everywhere).
