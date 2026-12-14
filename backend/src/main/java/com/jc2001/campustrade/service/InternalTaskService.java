package com.jc2001.campustrade.service;

import com.jc2001.campustrade.dto.response.ScheduledTaskResult;

// GENERATED FROM openapi.yaml —— 请勿手工修改
/**
 * InternalTaskService（Service 接口骨架）。
 *
 * <p><b>实现状态</b>：切片 3 的订单超时释放与交换过期任务已实现；切片 4 的两个任务保持未实现。
 *
 * <p><b>返回原始领域类型</b>（如 OrderDetail / PageResult&lt;ItemSummary&gt;），
 * 由 Controller 负责包成 ApiResponse —— 包络属接口层职责，不下沉到 Service。
 *
 * <p><b>下一步实现必须遵守</b>（见 idempotency-and-concurrency.md）：
 * <ul>
 *   <li>状态转换使用条件更新或乐观锁，<b>禁止「先查后改」</b>（R-18）</li>
 *   <li>占用/释放必须与 items.status 投影<b>同一事务</b>（R-16 / DD-01）</li>
 *   <li>部分唯一索引冲突（SQLState 23505）映射为对应域 409，而非 500</li>
 *   <li>归属校验失败返回 403，不返回 404（E-02）</li>
 * </ul>
 */
public interface InternalTaskService {

    /**
     * 订单超时释放（FR-601 / FR-307 / R-07）
     *
     * <p>对应 operationId: <code>runOrderTimeoutReleaseTask</code>
     */
    ScheduledTaskResult runOrderTimeoutReleaseTask();

    /**
     * 交换提议 72 小时过期（FR-602 / FR-408 / R-25）
     *
     * <p>对应 operationId: <code>runSwapProposalExpireTask</code>
     */
    ScheduledTaskResult runSwapProposalExpireTask();

    /**
     * 封禁到期自动解封（FR-506 / FR-603 / R-31）
     *
     * <p>对应 operationId: <code>runPenaltyAutoUnbanTask</code>
     */
    ScheduledTaskResult runPenaltyAutoUnbanTask();

    /**
     * 评价窗口关闭（FR-604 / R-14）
     *
     * <p>对应 operationId: <code>runReviewWindowCloseTask</code>
     */
    ScheduledTaskResult runReviewWindowCloseTask();

}
