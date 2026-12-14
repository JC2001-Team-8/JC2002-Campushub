# CampusHub

CampusHub is a campus marketplace built by JC2001 Group 8. Students can list second-hand items, find nearby sellers, and arrange a purchase or item exchange at a campus pickup point. Administrators handle listing reports, account restrictions and appeals. Payments in this proof of concept are simulated.

[Local development](#local-development) · [Classroom demo](#classroom-demo) · [Features and roles](#features-and-roles) · [Architecture and source map](#architecture-and-source-map) · [API and development checks](#api-and-development-checks) · [User documentation](#user-documentation)

## Features and roles

| Role | What you can do |
| --- | --- |
| Visitor | Browse listings, search by keyword, filter by category or trading area, and open item details. |
| Student | Register and sign in, manage a public profile, publish listings with photos, buy or exchange items, review completed trades, and report listings. |
| Restricted account | Review penalties and submit an eligible appeal. Trading permissions depend on the restriction. |
| Administrator | Review reports and appeals, moderate listings, manage account restrictions, and inspect the audit history. |

- **Sell and buy.** Set an item's category, condition, price and trading area. Checkout groups cart items by seller and reserves inventory. The buyer simulates payment, the seller marks the item handed over, and the buyer confirms receipt.
- **Exchange items.** Add eligible listings to an exchange package and propose a trade. The recipient can accept, decline or counter. Complete an accepted exchange by verifying its code and recording confirmation from both participants.
- **Review and report.** Leave feedback on eligible completed transactions. Track reports, penalties and appeals through the account pages, with in-app notifications for updates.

## Local development

These steps use Windows PowerShell. For prepared accounts, photos and transactions, follow the [classroom demo](#classroom-demo) workflow.

| Tool | Local setup |
| --- | --- |
| Git and PowerShell | Clone the repository and run the Windows commands below. |
| JDK and Maven | Use JDK 17 or 21 and Maven. The POM targets Java 11 bytecode. |
| PostgreSQL | Use PostgreSQL 15 with the server running and `psql` on your PATH. |
| Node.js and pnpm | Use Node.js 22.12 or newer in the 22.x series and pnpm. The repository's development tool configuration pins pnpm 10.34.3. |

### 1. Clone the repository and provision PostgreSQL

Start PostgreSQL 15, then open PowerShell. If GitHub prompts for authentication, use an account with repository access.

```powershell
git clone https://github.com/JC2001-Team-8/JC2002-Campushub.git
Set-Location JC2002-Campushub
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -W
```

In `psql`, run the first two lines only if the application role is new. Create the database only if it does not already exist. Use the existing application password if you reuse the role.

```sql
CREATE ROLE campus_trade LOGIN;
\password campus_trade
CREATE DATABASE campus_trade OWNER campus_trade;
\q
```

### 2. Build and start the backend

From the repository root in the same terminal, run the following commands. The password prompt takes the PostgreSQL application role password. Leave this terminal running.

```powershell
Set-Location backend
mvn -DskipTests package
$env:SPRING_DATASOURCE_URL = 'jdbc:postgresql://127.0.0.1:5432/campus_trade'
$env:SPRING_DATASOURCE_USERNAME = 'campus_trade'
$env:SPRING_FLYWAY_LOCATIONS = 'classpath:db/migration'
$env:SERVER_ADDRESS = '127.0.0.1'
$env:SERVER_PORT = '8080'
$env:APP_JWT_SECRET = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
$dbPassword = Read-Host 'PostgreSQL password for campus_trade' -AsSecureString
try {
    $env:SPRING_DATASOURCE_PASSWORD = [Net.NetworkCredential]::new('', $dbPassword).Password
    java -jar target/campus-trade.jar
} finally {
    Remove-Item Env:SPRING_DATASOURCE_PASSWORD
    $dbPassword.Dispose()
}
```

Flyway applies the [standard migrations](backend/src/main/resources/db/migration/) on startup. Wait for the [backend health endpoint](http://127.0.0.1:8080/actuator/health) to return `UP`.

### 3. Start the frontend

Open a second PowerShell window at the repository root.

```powershell
Set-Location frontend
pnpm install --frozen-lockfile
$env:VITE_BACKEND_URL = 'http://127.0.0.1:8080'
pnpm exec vite --host 127.0.0.1 --port 8443 --strictPort
```

Open the [marketplace](http://127.0.0.1:8443/). Choose **Log in**, then **Create an account** to register a student account. Use `Ctrl+C` in each application terminal to stop the services.

### Troubleshooting

| Symptom | Check |
| --- | --- |
| Backend authentication or connection error | Check that PostgreSQL is listening on port 5432 and that the JDBC URL, application role and password match the database you created. |
| Frontend loads but listings or login fail | Open the backend health endpoint, then check `VITE_BACKEND_URL` in the terminal running Vite. Restart Vite after changing it. |
| Flyway reports a checksum or version mismatch | Check the selected database and its Flyway history. Follow the classroom guide before reusing a database initialized with the old V7 presentation catalogue. |
| Classroom product images fail to load | Check that the 12 photos were copied to the `presentation` subdirectory of the path set in `APP_STORAGE_LOCAL_DIR` before starting Spring Boot. |

## Classroom demo

Follow the [Windows classroom setup guide](backend/demo/presentation/README.md) for the complete sequence. It creates the dedicated database, copies the 12 [product photos](backend/demo/presentation/photos/), initializes local accounts, and uses the running API to prepare orders and an exchange proposal.

| Service | Classroom setting |
| --- | --- |
| PostgreSQL | `127.0.0.1:5432`, database `campus_trade_demo` |
| Backend | [Health check on port 8081](http://127.0.0.1:8081/actuator/health), with the standard and [optional V9 migrations](backend/src/main/resources/db/demo-migration/) enabled |
| Frontend | [Classroom marketplace on port 8444](http://127.0.0.1:8444/), with `VITE_BACKEND_URL` set to `http://127.0.0.1:8081` |

| Username | Walkthrough |
| --- | --- |
| `alice` | Open seller orders and view the outgoing exchange proposal. |
| `bob` | Open buyer orders and respond to the exchange proposal. |
| `admin` | Open the administration dashboard, reports and user management. |
| `carol` | Inspect restricted-account behavior. |

Choose the local account passwords when running [Initialize-DemoAccounts.ps1](backend/demo/presentation/Initialize-DemoAccounts.ps1). For a live walkthrough, open Alice and Bob in separate browser profiles. Show the calculator order, the laptop stand order and the board game exchange. The [demo audit](backend/demo/presentation/AUDIT.md) explains how stock reservations and later transactions affect the listing count.

## Architecture and source map

```text
Browser → React + TypeScript → Vite proxy (/api, /static) → Spring Boot REST API
                                                           ├─ PostgreSQL 15 via Flyway-managed schema
                                                           └─ Local storage for uploaded images
```

The frontend uses React 19, Vite 8 and Tailwind CSS 4. The backend uses Spring Boot 2.7.18, Spring Security with JWTs, and Maven. [Spring Boot configuration](backend/src/main/resources/application.yml) defines the database, migrations, storage and service settings. [Vite configuration](frontend/vite.config.ts) defines the API and image proxy.

| Path | What to find there |
| --- | --- |
| [`frontend/src/`](frontend/src/) | React entry point, marketplace screens, shared components, API client, account features and admin views |
| [`backend/src/main/java/`](backend/src/main/java/) | Spring Boot entry point, controllers, business services and persistence |
| [`backend/src/main/resources/db/`](backend/src/main/resources/db/) | Standard and classroom Flyway migrations |
| [`backend/demo/presentation/`](backend/demo/presentation/) | Classroom scripts, product photography and setup guide |
| [`backend/src/test/`](backend/src/test/) and [`tests/`](tests/) | Backend tests, API and UI checks, integration scripts and browser scenarios |
| [`docs/`](docs/) | Requirements, design, handover notes, user guides and testing evidence |

## API and development checks

- **Runtime API.** Requests use the `/api/v1` prefix. With the development backend running, open [Swagger UI](http://127.0.0.1:8080/swagger-ui.html) or the [generated OpenAPI JSON](http://127.0.0.1:8080/v3/api-docs). Use port 8081 for the classroom backend.
- **Versioned reference.** See the [frozen iteration-one OpenAPI contract](docs/design/iteration1/design/openapi.yaml) and the [API contract notes](docs/design/iteration1/design/api-contract.md).

Run these checks from the repository root after installing frontend dependencies.

```powershell
node tests/frontend/failed-ui.cjs
python tests/api/check-slice4-contract.py
pnpm --dir frontend build
```

Run Maven-managed integration tests from `backend/` with an isolated test database. See the [test evidence](docs/testing/) for the revisions and environments used in prior runs.

## User documentation

- [Classroom setup and walkthrough](backend/demo/presentation/README.md) covers the current React demo.
- [Iteration 4 user manual](docs/user-guide/iteration4/USER-MANUAL.md) documents notifications, reviews, reports, penalties, appeals and administrator workflows. Its route examples use the iteration's original `/slice4/` interface.
- [Backend guide](docs/user-guide/README-backend.md) and [database guide](docs/user-guide/README-db.md) provide additional configuration and schema references.

CampusHub was developed by **JC2001 Group 8**. See the [repository contributors](https://github.com/JC2001-Team-8/JC2002-Campushub/graphs/contributors) for contribution history.