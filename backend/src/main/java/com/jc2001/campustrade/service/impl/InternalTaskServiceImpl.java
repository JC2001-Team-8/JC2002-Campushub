package com.jc2001.campustrade.service.impl;

import com.jc2001.campustrade.dto.response.ScheduledTaskResult;
import com.jc2001.campustrade.event.BusinessEventKey;
import com.jc2001.campustrade.event.BusinessEventPublisher;
import com.jc2001.campustrade.service.InternalTaskService;
import com.jc2001.campustrade.service.ItemService;
import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 系统定时任务实现。
 *
 * <p>切片 3 范围内实现：订单超时释放（FR-601 / R-07）、交换提议 72 小时过期（FR-602 / R-25）。
 * 切片 4 补齐封禁自动解封与评价窗口关闭，四个任务均已接入通知事件。
 *
 * <p>幂等性（IDEM-B）：所有状态推进均为条件更新，重复执行不产生重复副作用。
 */
@Service
public class InternalTaskServiceImpl implements InternalTaskService {

    /** 审计字段 created_by/updated_by 有外键约束，系统操作使用管理员账号作为 actor。 */
    private Long systemActor() {
        List<Long> ids = jdbc.queryForList("SELECT id FROM users WHERE role='ADMIN' ORDER BY id LIMIT 1", Long.class);
        if (!ids.isEmpty()) return ids.get(0);
        List<Long> any = jdbc.queryForList("SELECT id FROM users ORDER BY id LIMIT 1", Long.class);
        return any.isEmpty() ? null : any.get(0);
    }

    private final com.jc2001.campustrade.service.governance.DomainEvents notifications;
    private final JdbcTemplate jdbc;
    private final ItemService items;
    private final com.jc2001.campustrade.service.governance.GovernanceActions governance;
    private final com.jc2001.campustrade.service.OrderService orders;
    private final com.jc2001.campustrade.service.ReviewService reviews;
    private final BusinessEventPublisher events;

    public InternalTaskServiceImpl(JdbcTemplate jdbc, ItemService items,
            com.jc2001.campustrade.service.governance.DomainEvents notifications,
            com.jc2001.campustrade.service.governance.GovernanceActions governance,
            com.jc2001.campustrade.service.OrderService orders,
            com.jc2001.campustrade.service.ReviewService reviews, BusinessEventPublisher events) {
        this.notifications=notifications;
        this.governance=governance;
        this.orders=orders;
        this.reviews=reviews;
        this.jdbc = jdbc;
        this.items = items;
        this.events = events;
    }

    @Override @Transactional public ScheduledTaskResult runOrderTimeoutReleaseTask() {
        List<Long> ids = jdbc.queryForList(
                "SELECT id FROM orders WHERE status='PENDING_PAYMENT' AND now() >= expires_at ORDER BY id LIMIT 500",
                Long.class);
        int processed = 0, skipped = 0;
        for (Long orderId : ids) {
            int n = jdbc.update(
                    "UPDATE orders SET status='TIMEOUT_CANCELLED', cancelled_at=now(), cancel_reason='PAYMENT_TIMEOUT', "
                    + "version=version+1, updated_by=? WHERE id=? AND status='PENDING_PAYMENT' AND now() >= expires_at",
                    systemActor(), orderId);
            if (n != 1) { skipped++; continue; } // 与付款并发时被抢先，属正常跳过
            for (Long itemId : jdbc.queryForList("SELECT item_id FROM order_items WHERE order_id=?", Long.class, orderId)) {
                items.releaseOrderOccupation(itemId, orderId, systemActor(), "PAYMENT_TIMEOUT");
            }
            events.publish(BusinessEventKey.ORDER_TIMEOUT_RELEASED, java.util.Map.of(
                    "orderId", orderId, "reason", "PAYMENT_TIMEOUT"));
            notifications.order("ORDER_TIMEOUT_CANCELLED",orderId,null);
            processed++;
        }
        ScheduledTaskResult result = new ScheduledTaskResult();
        result.setTask("runOrderTimeoutReleaseTask");
        result.setProcessed(processed);
        result.setSkipped(skipped);
        result.setExecutedAt(Instant.now());
        return result;
    }

    @Override @Transactional public ScheduledTaskResult runSwapProposalExpireTask() {
        List<Long> ids = jdbc.queryForList(
                "SELECT id FROM swap_proposals WHERE status='PENDING' AND now() >= expires_at ORDER BY id LIMIT 500", Long.class);
        int processed = 0, skipped = 0;
        for (Long proposalId : ids) {
            int n = jdbc.update(
                    "UPDATE swap_proposals SET status='EXPIRED', termination_reason='EXPIRED_72H', version=version+1 "
                    + "WHERE id=? AND status='PENDING' AND now() >= expires_at", proposalId);
            if (n != 1) { skipped++; continue; }
            List<Long> itemIds = jdbc.queryForList(
                    "SELECT item_id FROM swap_proposal_items WHERE swap_proposal_id=?", Long.class, proposalId);
            for (Long itemId : itemIds) {
                items.releaseSwapOccupation(itemId, proposalId, systemActor(), "EXPIRED_72H");
            }
            jdbc.update("UPDATE swap_bundles SET status='PACKED', version=version+1 WHERE id IN ("
                    + "SELECT proposer_bundle_id FROM swap_proposals WHERE id=? "
                    + "UNION SELECT target_bundle_id FROM swap_proposals WHERE id=? AND target_bundle_id IS NOT NULL"
                    + ") AND status IN ('IN_SWAP','OCCUPIED')", proposalId, proposalId);
            events.publish(BusinessEventKey.SWAP_PROPOSAL_EXPIRED, java.util.Map.of(
                    "proposalId", proposalId, "reason", "EXPIRED_72H"));
            notifications.swap("SWAP_EXPIRED",proposalId,null);
            processed++;
        }
        ScheduledTaskResult result = new ScheduledTaskResult();
        result.setTask("runSwapProposalExpireTask");
        result.setProcessed(processed);
        result.setSkipped(skipped);
        result.setExecutedAt(Instant.now());
        return result;
    }


    @Override @Transactional public ScheduledTaskResult runPenaltyAutoUnbanTask() {
        List<Long> ids=jdbc.queryForList("SELECT id FROM penalties WHERE status IN ('ACTIVE','APPEALING') AND now()>=ends_at ORDER BY id LIMIT 500",Long.class);
        int processed=0,skipped=0;for(Long id:ids){if(governance.finish(id,null,"SYSTEM_EXPIRY","处罚已到期自动解除",true)){governance.closePendingAppeal(id,null,"处罚已到期，申诉自动结案（不视为申诉通过）");processed++;}else skipped++;}
        return result("runPenaltyAutoUnbanTask",processed,skipped);
    }


    @Override @Transactional public ScheduledTaskResult runReviewWindowCloseTask() {
        List<Long> ids=jdbc.queryForList("SELECT id FROM orders WHERE status='COMPLETED' AND review_status IN ('OPEN','BUYER_REVIEWED','SELLER_REVIEWED') AND now()>=review_deadline ORDER BY id LIMIT 500",Long.class);
        int processed=0,skipped=0;for(Long id:ids){if(orders.closeReviewWindow(id)){notifications.order("REVIEW_WINDOW_CLOSED",id,null);processed++;}else skipped++;}
        List<Long> swaps=jdbc.queryForList("SELECT p.id FROM swap_proposals p WHERE p.status='COMPLETED' AND now()>=p.completed_at+interval '7 days' AND (SELECT count(*) FROM reviews r WHERE r.swap_proposal_id=p.id)<2 AND NOT EXISTS(SELECT 1 FROM audit_logs a WHERE a.target_type='SWAP_PROPOSAL' AND a.target_id=p.id AND a.action='SWAP_REVIEW_WINDOW_CLOSE') ORDER BY p.id LIMIT 500",Long.class);
        for(Long id:swaps){if(reviews.closeSwapWindow(id))processed++;else skipped++;}return result("runReviewWindowCloseTask",processed,skipped);
    }
    private ScheduledTaskResult result(String task,int processed,int skipped){ScheduledTaskResult r=new ScheduledTaskResult();r.setTask(task);r.setProcessed(processed);r.setSkipped(skipped);r.setExecutedAt(Instant.now());return r;}

}
