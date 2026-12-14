# CampusHub browser validation after PR #9

The team recorded **31 passes, 1 partial result, 0 failures, 0 blocked and 0 unexecuted** across 32 browser scenarios. This is cumulative coverage across revisions. Only six cases ran on [f2659c0](https://github.com/JC2001-Team-8/JC2002-Campushub/commit/f2659c0a5003ab874603932c81797341e0796b8c) before [PR #9](https://github.com/JC2001-Team-8/JC2002-Campushub/pull/9) merged as `633ae6f`.

[Latest outcome by case](browser-status.csv) · [Earlier browser results](prior-browser.csv) · [Earlier diagnostic checks](failed-case-retest.md)

| Run | Scope | Pass | Fail | Partial | Blocked |
|---|---|---:|---:|---:|---:|
| Earlier browser run | 32 cases | 14 | 4 | 11 | 3 |
| 143336d | 18 previously unresolved | 12 | 5 | 1 | 0 |
| f2659c0 | 5 failures plus SWP-05 | 6 | 0 | 0 | 0 |

SWP-05 had already passed the functional check. Its second run checked persistence. Backend and component test counts are separate.

## Six targeted checks

A teammate used a real browser, Spring Boot and isolated PostgreSQL. The original demo database was preserved. This summary uses the team's written results. The six screenshots, HTTP trace and SQL output remain outside this repository.

| Case | Observations |
|---|---|
| PUR-10 | GET for an unauthorized previous order returned 403. POST /api/v1/orders returned 201. Two seller orders were created, the cart emptied and no submission error appeared. Single-seller checkout opened the new detail. The summary did not specify the subsequent detail GET status. |
| PUR-07 | Order COMPLETED, item SOLD. My Listings showed Sold and 0 available with Edit and Delist hidden. A third user's cart request returned 422. |
| SWP-08 | Both reviews persisted. Reload and sign-in retained reviewed status. Duplicate submission returned 409. |
| SWP-09 | Rejecting fresh and seeded proposals restored both items. Upgrading V7 to V8 cleared the rejected seed proposal's residual occupation without affecting unrelated records. |
| SWP-11 | The expiry task set EXPIRED, restored both inventories and the page reported release. |
| SWP-05 | Incorrect and expired codes returned 422. After the expired request the database retained EXPIRED and the UI showed expiry. |

**PUR-07 correction.** The team rechecked SQL for both versions. The completed sale's occupation had `released_at IS NULL` in both. The previous claim of a release timestamp is withdrawn. The item was sold, had zero availability and could not be repurchased.

## Outstanding acceptance decision

GOV-11 remains partial on 143336d. Read state persisted, user isolation passed and read_at was populated. updated_by was null and no separate actor audit event was observed. Confirm the audit requirement before changing behavior.
