# Trade Portal

A bank portal for import letters of credit (LC), letters of guarantee (LG), import documentary collections (IDC),
outward and inward transfers and FX deals, with maker-checker approval for branches, Central Operations,
Capital Market and Fees Management, ending on **PAPSS** or **SWIFT** by routing rules.

- Functional specification: [docs/01-functional-specification.md](docs/01-functional-specification.md)
- Design, design review, usability walkthrough and database tests: [docs/02-design-and-review.md](docs/02-design-and-review.md)
- White-label design system (components, theming, RTL): [docs/03-design-system.md](docs/03-design-system.md), live at `/design-system`
- Screenshots: [docs/screenshots](docs/screenshots)

| Part | Tech |
|---|---|
| Frontend | Angular 22 single-page app (`frontend/`) |
| Backend | Quarkus 3.40, Java 21 (`backend/`) |
| Database | PostgreSQL, Oracle, MySQL or SQL Server, one Liquibase schema |

Core banking (Temenos IRIS), screening (Firco), the PAPSS middleware and SWIFT are behind adapters and **mocked** in this build.

## Run it locally

Needs Java 21, Maven 3.9, Node 22 and a database.

```bash
# PostgreSQL example
createuser -s trade && createdb -O trade trade   # password: trade
scripts/build-all.sh            # builds the SPA into the Quarkus app
java -jar backend/target/quarkus-app/quarkus-run.jar
# open http://localhost:8080 and pick a demo user (password: demo)
```

Other engines: build and run with the matching profile, and point `DB_URL`, `DB_USER`, `DB_PASSWORD` at your database.

```bash
scripts/build-all.sh oracle   # or mysql, mssql
DB_URL=jdbc:oracle:thin:@host:1521/SERVICE DB_USER=trade DB_PASSWORD=*** \
  java -Dquarkus.profile=oracle -jar backend/target/quarkus-app/quarkus-run.jar
```

For frontend development, run the backend on 8080 and `cd frontend && npx ng serve` (proxies `/api`).

## Demo users

| User | Role | Branch |
|---|---|---|
| bm1, bm2 | Branch maker | 001, 002 |
| bc1 | Branch checker | 001 |
| om1 | Central ops maker | head office |
| oc1 | Central ops checker | head office |
| ops2 | Central ops maker and checker (shows the four-eyes rule) | head office |
| cm1 / cc1 | Capital market maker / checker | head office |
| fm1 / fc1 | Fees maker / checker | head office |

Demo triggers: a party name containing **Sanction** is a screening hit; a beneficiary containing **Reject** is
rejected by the network (debit reversed); one containing **Timeout** goes to investigation; bank `XBLKXXXX` is not on
the allowed list; account `0010099900001` is closed.

## Tests

```bash
cd backend && mvn test                  # 24 tests, needs PostgreSQL database trade_test (user trade)
scripts/api-smoke.sh http://localhost:8080          # every flow and role through the API
NODE_PATH=$(npm root -g) node e2e/walkthrough.cjs   # browser cycle with screenshots (Playwright)
```
