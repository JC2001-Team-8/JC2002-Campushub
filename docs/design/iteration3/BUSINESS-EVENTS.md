# 切片 3 业务事件清单（供切片 4 写通知）

| 项目 | 内容 |
| --- | --- |
| 交付切片 | 切片 3：购买与交换（3A / 3B） |
| 依据 | `ITERATION-PLAN-VERTICAL-SLICES.md` E-10；`DEFINITIONS-AND-PROTOCOLS.md` §2 |
| 约束 | 切片 3 **只发布事件、不写 `notifications` 表**；通知写入由切片 4 的 `NotificationService` 实现 |
| 机制状态 | **权威文档 `DEFINITIONS-AND-PROTOCOLS.md` §2.3 仍为待裁决**。当前代码为便于切片 4 接入，临时按候选 A（Spring `ApplicationEventPublisher`）实现；最终机制由切片 3/4 负责人裁决，若改为候选 B 须先走 `api-freeze.md` §4 与 `V5+` 迁移审批。 |
| 幂等要求 | 事件必须幂等：同一业务事件重复发布不得重复生成通知；建议以 `eventKey` 去重 |

> 本文件只交付事件清单，不新增契约、不新增迁移、不写通知表。

## 事件清单

| # | eventKey | 触发 operationId | 参与方 | 载荷要点 | 幂等建议（去重键） |
| --- | --- | --- | --- | --- | --- |
| 1 | `ORDER_SUBMITTED` | `submitOrder` | 买家、卖家 | orderId、orderNo、itemIds、expiresAt | orderId |
| 2 | `ORDER_PAID` | `mockPayOrder` | 买家、卖家 | orderId、amount、paidAt | orderId + PAID |
| 3 | `ORDER_CANCELLED` | `cancelOrder` | 买家、卖家 | orderId、cancelReason、cancelNote | orderId + CANCELLED |
| 4 | `ORDER_TIMEOUT_RELEASED` | `runOrderTimeoutReleaseTask` | 买家、卖家 | orderId、releasedItemIds | orderId + TIMEOUT |
| 5 | `ORDER_PICKUP_POINT_SELECTED` | `selectPickupPoint` | 卖家 | orderId、pickupPointId | orderId + pickupPointId |
| 6 | `ORDER_DELIVERED` | `markOrderDelivered` | 买家 | orderId、deliveredAt | orderId + DELIVERED |
| 7 | `ORDER_COMPLETED` | `confirmOrderReceipt` | 买家、卖家 | orderId、completedAt | orderId + COMPLETED |
| 8 | `SWAP_PROPOSAL_RECEIVED` | `createSwapProposal` | 目标方 | proposalId、proposerId、targetItemIds | proposalId |
| 9 | `SWAP_PROPOSAL_ACCEPTED` | `acceptSwapProposal` | 发起方、目标方 | proposalId、swapCodeId | proposalId + ACCEPTED |
| 10 | `SWAP_PROPOSAL_REJECTED` | `rejectSwapProposal` | 发起方 | proposalId、reason | proposalId + REJECTED |
| 11 | `SWAP_PROPOSAL_COUNTERED` | `counterSwapProposal` | 原发起方 | proposalId、newProposalId | proposalId + COUNTERED |
| 12 | `SWAP_PROPOSAL_CANCELLED` | `cancelSwapProposal` | 双方 | proposalId、reason | proposalId + CANCELLED |
| 13 | `SWAP_PROPOSAL_EXPIRED` | `runSwapProposalExpireTask` | 双方 | proposalId、expiredAt | proposalId + EXPIRED |
| 14 | `SWAP_COMPLETED` | `confirmSwap` | 双方 | proposalId、completedAt | proposalId + COMPLETED |
| 15 | `SWAP_REVIEW_SUBMITTED` | `createSwapReview` | 被评价方 | proposalId、reviewId、rating | reviewId |
| 16 | `SWAP_PROPOSAL_VOIDED` | `voidActiveProposalsForItem`（R-24 / 切片 4 下架联动） | 双方 | proposalId、itemId、reason | proposalId + VOID |

## 消费方约定（交给切片 4）

1. 切片 4 的 `NotificationService` 负责把上述事件落库为 `notifications` 记录；切片 3 不直接调用。
2. 通知写入必须幂等：同一 `eventKey` + 业务主键重复消费只产生一条通知。
3. 处罚类通知不可关闭（R-32/R-34），与 `updateMyNotificationSettings` 的 `inAppEnabled` 无关。
4. 当前代码临时按候选 A 实现，见 `src/main/java/com/jc2001/campustrade/event/`；机制最终裁决仍以 `DEFINITIONS-AND-PROTOCOLS.md` §2.3 为准。切片 4 监听 `BusinessEvent`，按 `getKey()` 分发。
