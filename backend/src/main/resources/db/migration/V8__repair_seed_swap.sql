-- V3 recorded both occupations but only the target in the proposal snapshot.
-- Only the original proposer-owned item with a matching SWAP ledger entry qualifies.
INSERT INTO swap_proposal_items
    (swap_proposal_id, item_id, title_snapshot, price_snapshot, created_by)
SELECT DISTINCT p.id, i.id, i.title, bi.price_snapshot, p.proposer_id
FROM swap_proposals p
JOIN swap_bundle_items bi ON bi.swap_bundle_id = p.proposer_bundle_id
JOIN items i ON i.id = bi.item_id AND i.seller_id = p.proposer_id
JOIN item_occupations o ON o.item_id = i.id AND o.ref_type = 'SWAP' AND o.ref_id = p.id
WHERE p.proposal_no = 'SWP-DEMO-0001'
ON CONFLICT (swap_proposal_id, item_id) DO NOTHING;

-- Repair earlier cancellations without releasing any other proposal's stock.
WITH released AS (
    UPDATE item_occupations o
    SET released_at = now(), release_reason = 'SEED_SWAP_CLOSED', version = o.version + 1
    FROM swap_proposals p
    WHERE p.proposal_no = 'SWP-DEMO-0001'
      AND p.status IN ('REJECTED', 'COUNTERED', 'EXPIRED', 'CANCELLED')
      AND o.ref_type = 'SWAP' AND o.ref_id = p.id AND o.released_at IS NULL
    RETURNING o.item_id
)
UPDATE items i SET status = 'IN_SALE', version = i.version + 1
FROM released r WHERE i.id = r.item_id AND i.status = 'SWAPPING';
