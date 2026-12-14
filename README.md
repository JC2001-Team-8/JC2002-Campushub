# CampusHub · JC2001 Group 8

CampusHub is a campus C2C marketplace for local use. Run PostgreSQL 15, Spring Boot and React on the same computer.

## Local setup

Follow the [Windows setup and demonstration guide](backend/demo/presentation/README.md) from a clean checkout. Use JDK 17 or 21, Maven, Node.js 22.12+ and pnpm. Start PostgreSQL (5432), the backend (8081), then the frontend (8444). Open [CampusHub](http://127.0.0.1:8444/).

Run the backend commands from `backend/` and the frontend commands from `frontend/`. Keep the demo Flyway location enabled only for the dedicated demo database. See the guide before reusing a database with the old V7 presentation catalogue.

## Source map

| Path | Role |
| --- | --- |
| backend/src/main/java/com/jc2001/campustrade/ | Spring Boot entry point, controllers, services, repositories and DTOs |
| backend/src/main/resources/db/migration/ | Standard Flyway migrations |
| backend/src/main/resources/db/demo-migration/ | Optional classroom catalogue |
| backend/demo/presentation/ | Setup scripts, photos and demo instructions |
| backend/src/test/ | Maven-managed tests |
| frontend/src/main.tsx and App.tsx | React entry point, screens and navigation |
| frontend/src/api/ | HTTP client and API types |
| frontend/src/components/ | Shared views and controls |
| frontend/src/features/account/ | Account, orders and seller views |
| frontend/src/features/governance/ | Administrator views |
| tests/api/, tests/frontend/, tests/integration/, tests/e2e/ | Contract checks, UI logic, integration checks and browser scenarios |
| docs/ | Requirements, design, handover, user guide and test evidence |

## Checks

From the repository root after installing frontend dependencies, run `node tests/frontend/failed-ui.cjs` for isolated UI regressions and `python tests/api/check-slice4-contract.py` for static contract checks. Run `pnpm build` from `frontend/`. Use a dedicated test database for backend integration tests. Historical results in [docs/testing](docs/testing/) apply only to the versions recorded there.
