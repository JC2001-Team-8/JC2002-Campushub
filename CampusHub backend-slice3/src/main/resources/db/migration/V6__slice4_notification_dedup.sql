-- Additive migration; V1-V5 remain immutable.
ALTER TABLE notifications ADD COLUMN event_key VARCHAR(200) NULL;
CREATE UNIQUE INDEX uq_notifications_recipient_event ON notifications(recipient_id,event_key) WHERE event_key IS NOT NULL;
-- One closure marker per completed swap; the transaction status remains COMPLETED.
CREATE UNIQUE INDEX uq_audit_swap_review_close ON audit_logs(target_id) WHERE action='SWAP_REVIEW_WINDOW_CLOSE' AND target_type='SWAP_PROPOSAL';
