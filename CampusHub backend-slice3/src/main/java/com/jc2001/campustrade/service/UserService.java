package com.jc2001.campustrade.service;

import com.jc2001.campustrade.dto.request.NotificationSettings;
import com.jc2001.campustrade.dto.request.UpdateProfileRequest;
import com.jc2001.campustrade.dto.request.UserTradeZonesRequest;
import com.jc2001.campustrade.dto.response.CurrentUserResponse;
import com.jc2001.campustrade.dto.response.UserProfile;

// GENERATED FROM openapi.yaml —— 请勿手工修改
/**
 * UserService（Service 接口骨架）。
 *
 * <p><b>实现状态</b>：业务逻辑已由实现类提供。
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
public interface UserService {

    /**
     * 修改昵称与头像（FR-105 / FR-106）
     *
     * <p>对应 operationId: <code>updateMyProfile</code>
     */
    CurrentUserResponse updateMyProfile(UpdateProfileRequest body);

    /**
     * 设置常用交易区域（FR-107）
     *
     * <p>对应 operationId: <code>setMyTradeZones</code>
     */
    CurrentUserResponse setMyTradeZones(UserTradeZonesRequest body);

    /**
     * 查询通知设置（任务书能力，AQ-01）
     *
     * <p>对应 operationId: <code>getMyNotificationSettings</code>
     */
    NotificationSettings getMyNotificationSettings();

    /**
     * 修改通知设置（任务书能力，AQ-01）
     *
     * <p>对应 operationId: <code>updateMyNotificationSettings</code>
     */
    NotificationSettings updateMyNotificationSettings(NotificationSettings body);

    /**
     * 查看他人公开个人主页（FR-108）
     *
     * <p>对应 operationId: <code>getPublicProfile</code>
     */
    UserProfile getPublicProfile(Long userId);


    // Governance may update only status/restricted_until/version (E-07).
    void lockForGovernance(Long userId);
    void setRestrictionForGovernance(Long userId,java.time.Instant until);

}
