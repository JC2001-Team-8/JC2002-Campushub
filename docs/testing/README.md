# CampusHub test evidence · 13 December 2026

[Latest browser retest, screenshot index and defect register](browser/README.md) · 14 passed, 4 failed, 11 partial, 3 blocked. Earlier counts below describe the first run.

## Automated checks on 9aa071c

| Run | Passed | Failed | Evidence |
| --- | ---: | ---: | --- |
| Spring Boot with PostgreSQL 15 | 55 | 0 | [Cases, assertions and timings](integration/results.csv) · [Maven excerpt](integration/build-extract.log) · [Run summary](integration/summary.json) |
| Java components | 9 | 1 | [Checks](checks/ComponentChecks.java) · [Assertion log](checks/component.log) |
| Mocked client requests | 10 | 0 | [Checks](checks/client.mjs) · [Expected and observed requests](checks/client-results.json) · [Log](checks/client.log) |

[Component and client results](checks/results.csv) list individual outcomes. The integration run matched all 55 expected suite and method pairs in Surefire XML. The duplicate username message corresponds to S1-02, which expects HTTP 409. The client checks use a fake fetch implementation and do not contact the server.

The two check scripts are snapshots of the executed harnesses. The client harness ran from a temporary qa folder beside CampusHub frontend with TypeScript 5.9.3 unpacked under qa/package. The Java harness used JDK 21 and the backend classes and dependencies. Integration test sources remain in the existing backend test directory.

## Browser checks on demo commit 0d861a05

[Workflow results](browser/workflows.csv) cover 29 attempted scenarios in an isolated database. PASS means the main browser action succeeded (10). PARTIAL means only some steps were verified (16). FAIL records an observed discrepancy (3). The final observation column documents limits, including checks that the UI could not perform. Three additional scenarios are marked BLOCKED and excluded from the 29 attempts. These results do not extend the automated pass count.

- PUR-10 displayed a submission error even though two orders appeared after refresh. Check the order list before retrying.
- SWP-08 left the review form accessible and the new feedback was missing from received reviews. The data layer was not independently checked.
- GOV-09 left appeal 3 submitted after two rejection attempts. The seeded appeal 1 was rejected successfully.

[Demo HTTP observations](browser/http.json) cover login, profile access, logout and image requests. C10 expects immediate token invalidation. The demo returned 200 for the profile request using the prior token after logout. S1-01 only checks the logout response. These are different assertions.

## Follow-up verification

[Coverage for all 32 cases](browser/coverage.csv) preserves the initial result alongside the latest browser assessment. The last column links related earlier integration assertions, not equivalent browser passes. A blank means no direct match was used. Timings come from the original Surefire XML.

- GOV-09: on 13 December at 15:36:12, appeal 3 was rejected on retry. A reload retained REJECTED. Audit History showed APPEAL_RESOLVE for appeal 3. Account 5 remained restricted under penalty 5. Expiry and replay were not observed in the browser. The earlier submission issue is not a confirmed persistent defect.
- PUR-07: the seller saw Active and zero available for listing 22. Edit was refused. This demonstrates a label inconsistency, not a second sale.
- SWP-08: exchange 3 still offered a review after reload. The received list showed the order 7 review but not the test exchange text. Server-side duplication is unproven.

[Isolated frontend tests](checks/workflow-boundaries.cjs) · [Observed output](checks/workflow-boundaries.log). Run from the repository root with the locked frontend dependencies installed using `node docs/testing/checks/workflow-boundaries.cjs "CampusHub frontend"`. The script evaluates selected initializers from App.tsx with synthetic data. No live requests are sent. The normalized App.tsx source matched both tested snapshots. 13 passed and 3 failed. Exit 1 reflects the failures.

1. SOLD maps to Active.
2. PUR-10 reproduces a misleading submission error when the simulated two-order response succeeds but refreshing a previously selected order fails. The control with no previous selection succeeds. This is a possible explanation, not a captured server trace.
3. The exchange review guard resets when local state is cleared. The test does not establish whether a duplicate reaches storage.

### Scenarios with separate integration evidence

| Browser case | Executed backend assertions | Remaining browser limitation |
| --- | --- | --- |
| SWP-10 | S3-07 selects A1, releases A2, keeps A1 and B1 occupied, returns COUNTERED on the original and 409 on the second counter. | No eligible two-item proposal. |
| SWP-11 | S3-08 moves expiry one minute into the past in a test database, invokes expiry processing and checks EXPIRED_72H and availability. S3-09 checks late acceptance. | No natural 72-hour wait or live scheduler run. |
| GOV-05 | S4-08 checks one voided exchange, the banned item, the released counterpart, no active occupations, expired code, two notifications and an audit record. | No new accepted exchange available for takedown. |
