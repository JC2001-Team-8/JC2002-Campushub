# CampusHub test evidence · 13 December 2026

## Automated checks on 9aa071c

| Run | Passed | Failed | Evidence |
| --- | ---: | ---: | --- |
| Spring Boot with PostgreSQL 15 | 55 | 0 | [Cases, assertions and timings](integration/results.csv) · [Maven excerpt](integration/build-extract.log) · [Run summary](integration/summary.json) |
| Java components | 9 | 1 | [Checks](checks/ComponentChecks.java) · [Assertion log](checks/component.log) |
| Mocked client requests | 10 | 0 | [Checks](checks/client.mjs) · [Expected and observed requests](checks/client-results.json) · [Log](checks/client.log) |

[Component and client results](checks/results.csv) list individual outcomes. The integration run matched all 55 expected suite and method pairs in Surefire XML. The duplicate username message corresponds to S1-02, which expects HTTP 409. The client checks use a fake fetch implementation and do not contact the server.

The two check scripts are snapshots of the executed harnesses. The client harness ran from a temporary qa folder beside CampusHub frontend with TypeScript 5.9.3 unpacked under qa/package. The Java harness used JDK 21 and the backend classes and dependencies. Integration test sources remain in the existing backend test directory.

## Browser checks on demo commit 0d861a05

[Workflow results](browser/workflows.csv) cover 29 attempted scenarios in an isolated database. PASS means the main browser action succeeded (10). PARTIAL means only some steps were verified (16). FAIL records an observed discrepancy (3). The final observation column documents limits, including checks that the UI could not perform. Unexecuted scenarios are excluded. These results do not extend the automated pass count.

- PUR-10 displayed a submission error even though two orders appeared after refresh. Check the order list before retrying.
- SWP-08 left the review form accessible and the new feedback was missing from received reviews. The data layer was not independently checked.
- GOV-09 left appeal 3 submitted after two rejection attempts. The seeded appeal 1 was rejected successfully.

[Demo HTTP observations](browser/http.json) cover login, profile access, logout and image requests. C10 expects immediate token invalidation. The demo returned 200 for the profile request using the prior token after logout. S1-01 only checks the logout response. These are different assertions.
