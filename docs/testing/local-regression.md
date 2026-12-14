# Local regression checks after the directory update

See [PR #9 browser validation](pr9-validation.md) for the later live checks and cumulative results.

Baseline 143336d. These results supplement the earlier browser record. They do not replace it.

| Check | Result |
| --- | --- |
| Isolated UI checks using Node and TypeScript | 5 passed. Sold listing, all seven status mappings, split checkout with a previous selection, cart refresh failure after checkout, and the viewer's review flag after a reload with mocked data. |
| TypeScript and Vite | Type checking passed and Vite emitted the frontend bundles using cached dependencies. |
| Java | JDK 21 compiled the three changed files against cached project classes and dependencies. No full Maven run. |
| PostgreSQL and browser | Pending. No local database or Docker daemon available for this run. |

Run `node tests/frontend/failed-ui.cjs` from the root after installing dependencies. From `frontend/`, run `pnpm exec tsc --noEmit` and `pnpm build`.

## Remaining checks on an isolated database

1. Start with the [demo instructions](../../backend/demo/presentation/README.md). Verify that Flyway applies V7 for token revocation, V8 for the seed repair and V9 for the optional catalogue.
2. PUR-07. Complete a purchase and reload the seller's listings. The item must read Sold and must not count as active.
3. PUR-10. Select an earlier order, then check out items from two sellers in the same zone. Confirm both new orders in My Orders and no false failure notice. Repeat with a single seller and confirm the new detail opens.
4. SWP-08. Review a completed exchange, reload and log in again. The reviewer must see Reviewed. The other participant must retain their own independent review state.
5. SWP-09. Reject the pending SWP-DEMO-0001 on fresh seed data. Verify both goods return to IN_SALE and no live SWAP occupation remains for this proposal. On an upgraded copy with an earlier rejection, verify V8 releases only the stale occupations. Repeat with a newly created proposal.
6. Change the price or zone concurrently during checkout. Verify the order uses a consistent snapshot or the transaction fails without reserving any items.
