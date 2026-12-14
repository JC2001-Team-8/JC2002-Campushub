# CampusHub | Supplemental checks, 14 December 2026

Source: febdd96. Only new cases were executed. No production files changed.

| Layer | Result | Evidence |
|---|---|---|
| Java services with JDBC fixtures | 15/15 passed | [Source](../../tests/integration/TradeBoundaryChecks.java) |
| Appeal form callbacks with mocked fetch and hooks | 4/4 passed | [Source](../../tests/api/appeal-decision.mjs) |
| Earlier backend run on 05ad7a7 | 55/55 passed, not rerun | [Prior results](prior-backend.csv) |
| Earlier browser retest on 0d861a05 | 14 passed, 4 failed, 11 partial, 3 blocked | [Status by case](prior-browser.csv) |

The earlier backend CSV is from run 20261214-164017 (offline Jupiter). XML names refer to that run's local files. The directory move preserved source content. Browser statuses use the later 13 December coverage sheet, not the first attempt. They are historical, not a fresh assessment of main.

## Scope

The Java checks call real service methods with synthetic rows. They verify error codes and one attempted expiry update, not transaction commit or rollback. The client checks exercise Appeals, DecisionForm, ReasonForm and api.ts without mounting a DOM. A successful mock response cannot establish persistence. Docker access was denied and the local API was offline. No live browser or database results are claimed for this run.

## Run only these checks

From the repository root with JDK 21, Maven, Node 22 and frontend dependencies installed:

```sh
mvn -f backend/pom.xml -Dmaven.test.skip=true compile dependency:copy-dependencies
java -cp "backend/target/classes:backend/target/dependency/*" tests/integration/TradeBoundaryChecks.java
node tests/api/appeal-decision.mjs
```

On Windows replace the Java classpath separator with a semicolon. This run used cached compiled classes and dependencies, and TypeScript 5.9.3. The Node script accepts optional frontend and TypeScript file paths.

## Observed output

```text
PASS cart-RESERVED ITEM_ALREADY_RESERVED
PASS cart-SWAPPING ITEM_RESERVED_BY_SWAP
PASS cart-SOLD ITEM_NOT_PURCHASABLE
PASS cart-BANNED ITEM_NOT_PURCHASABLE
PASS PENDING-outsider-detail FORBIDDEN
PASS PENDING-outsider-code FORBIDDEN
PASS PENDING-outsider-verify FORBIDDEN
PASS PENDING-outsider-confirm FORBIDDEN
PASS ACCEPTED-outsider-detail FORBIDDEN
PASS ACCEPTED-outsider-code FORBIDDEN
PASS ACCEPTED-outsider-verify FORBIDDEN
PASS ACCEPTED-outsider-confirm FORBIDDEN
PASS pending-read SWAP_CODE_NOT_ISSUED
PASS pending-verify SWAP_CODE_NOT_ISSUED
PASS expired-correct-code SWAP_CODE_INVALID
PASS no decision form for resolved appeal
PASS whitespace reason sends no request
PASS reject sends trimmed note, decision and idempotency key
PASS successful response clears note and increments revision once
```

## Remaining browser checks

[Steps and expected results](../../tests/e2e/remaining.md)
