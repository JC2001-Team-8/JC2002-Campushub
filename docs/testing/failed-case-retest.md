# Targeted follow-up — 14 December 2026

Source d54e5d5. No existing passing suites were run. These checks do not supersede [browser results](prior-browser.csv). Docker access was denied and the application ports were offline.

| Case | Finding | Still required |
|---|---|---|
| PUR-07 | FAIL. App.tsx maps SOLD to Active. | Verify the seller listing after a real sale. |
| PUR-10 | FAIL with simulated ownership error. After creating orders 10 and 11, the client refreshed previously selected order 8. Its rejected request triggered a submission failure message. | Check both new order IDs and the actual response in a multi-seller checkout. |
| SWP-08 | FAIL with cleared local state. A completed exchange with an earlier review is treated as unreviewed when the client map is empty. | Inspect persisted reviews and whether the map is restored during real reload. |
| SWP-09 | INCONCLUSIVE. With two matching occupation rows both items were released. Simulating zero matching rows for item 8 left it SWAPPING. | Compare proposal items, active occupations and item status in the demo database and a fresh swap. No cause established. |

## Reproduction

Run from root after installing frontend dependencies and compiling backend classes with dependencies in backend/target/dependency. Use a semicolon between Java classpath entries on Windows. The Node script intentionally exits 1 while assertions fail. The Java diagnostic asserts the observed behavior of two fixtures, not business acceptance.

```sh
node tests/api/failed-ui.cjs
java -cp "backend/target/classes:backend/target/dependency/*" tests/integration/SwapReleaseCheck.java
```

The local run used Node 22, TypeScript 5.9.3 and cached JDK 21 project classes. The Node test extracts functions from App.tsx and supplies a mock order API. The Java test invokes the release helper with JDBC fixtures. No browser, SQL transaction or actual customer data was used.

```
FAIL PUR-07 SOLD -> Active
FAIL PUR-10 created 2 -> refresh 8 -> 提交订单失败 AUTH_NOT_RESOURCE_OWNER
FAIL SWP-08 review flag lost when local state resets
missingMatch8=false stillSwapping=[]
missingMatch8=true stillSwapping=[8]
```
