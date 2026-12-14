# Remaining browser verification

Use isolated demo accounts. Record IDs, status before and after refresh, and the response to each action. Skip passed cases. The status is from the last browser retest.

| Case | Prior status | Check |
|---|---|---|
| PUR-07 | FAIL | Complete a single-stock sale. Compare seller listing with SOLD and available quantity zero. Previously shown as Active. |
| PUR-09 | PARTIAL | Check natural timeout and refresh both accounts. S3-04 covers the scheduled task only. |
| PUR-10 | FAIL | Submit items from two sellers with an earlier order selected. Capture order IDs before refresh and check for the observed AUTH_NOT_RESOURCE_OWNER without resubmitting. |
| SWP-02 | PARTIAL | Create two fresh bundles and verify both sides see the same pending proposal and occupied items. |
| SWP-03 | PARTIAL | Check visibility before acceptance with a third account. New service checks cover both states. |
| SWP-04 | PARTIAL | Verify accepted status survives a repeated action. S3-05 already covers the API replay. |
| SWP-05 | PARTIAL | Compare UI and service response for an expired code. The new check covers rejection only. |
| SWP-06 | PARTIAL | Check the refreshed UI after verification. S3-05 already covers duplicate verification. |
| SWP-08 | FAIL | Compare review creation, received list and form after reload. Repeat form was visible and the exchange review was missing. |
| SWP-09 | FAIL | Reject a freshly created proposal and inspect both items. Seeded proposal 1 left item 8 SWAPPING. Compare with S3-06 before attributing this to service logic. |
| SWP-10 | BLOCKED | Create a two-item offer, counter for one item and inspect release of the omitted item. Setup unavailable in demo UI. |
| SWP-11 | BLOCKED | Use a fresh pending proposal with a controlled expiry. Check both listings after expiry. See S3-08. |
| GOV-02 | PARTIAL | Check the browser response for signed-out versus ordinary-user admin access. See S4-01 for backend coverage. |
| GOV-05 | BLOCKED | Take down an item in an accepted, unconfirmed swap. Inspect both notifications, remaining item and code. See S4-08. |
| GOV-06 | PARTIAL | Check the notification count after replay of a ban. S4-02 covers the ban itself. |
| GOV-08 | PARTIAL | Check the appeal owner and audit timeline. S4-04 already covers a different user attempting to appeal. |
| GOV-09 | PARTIAL | Appeal 3 was REJECTED on refresh in the later retest. Verify expiry and repeated task execution separately. See S4-05. New checks cover form behavior. |
| GOV-11 | PARTIAL | Compare read state across accounts and audit fields. S4-13 covers private read scope. |
