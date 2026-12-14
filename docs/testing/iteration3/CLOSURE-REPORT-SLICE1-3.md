# 切片 1–3 后端闭合报告

| 项目 | 内容 |
| --- | --- |
| 范围 | 切片 1（账户与共享内核）、切片 2（商品与检索）、切片 3（购买与交换） |
| 本次动作 | 只针对后端代码、测试与留痕修复；**前端在独立仓库，未在本仓处理** |
| 依据 | `handover/COLLABORATION-RULES.md` §4 十项交接清单；`handover/ITERATION-PLAN-VERTICAL-SLICES.md`；`handover/EXECUTION-CHECKLIST.md` |
| 日期 | 2026-12-03 |
| 环境 | JDK 11（Temurin 11.0.32）+ Maven 3.9.9 + PostgreSQL 15.20（本地库 `campus_trade`） |

---

## 1. 结论

- 三个切片的**后端代码级验收通过**：构建通过、35 项验收测试全绿、健康检查 UP、契约与 V1–V4 哈希未变、切片 1–3 接口 TODO 清零、交付物（Entity/Repository/业务事件发布器）补齐。按权威 `EXECUTION-CHECKLIST.md` 的 10 项交接清单，第 8/9/10 项仍待人工，**流程闭合尚未完成**。
- **仍不能由本代理单方面完成的 3 项**：合并 main、下一片负责人评审、口头交接（见 §6）。
- **前端**：本仓库无前端代码，切片 1/2/3 的页面与联调需在独立前端仓库闭合（见 §6）。

## 2. 构建与测试证据

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 全量构建 + 测试 | `mvn -B -ntp clean package` | **BUILD SUCCESS** |
| 测试总数 | — | **Tests run: 35, Failures: 0, Errors: 0, Skipped: 0** |
| 切片 1 验收 | `-Dtest=Iteration2Slice1AcceptanceTest` | 9 / 9 通过 |
| 切片 2 验收 | `-Dtest=Iteration2Slice2AcceptanceTest` | 10 / 10 通过 |
| 切片 3 验收 | `-Dtest=Iteration3AcceptanceTest` | 16 / 16 通过 |
| 健康检查 | `GET /actuator/health` | `{"status":"UP","groups":["db-readiness","liveness","readiness"]}` |
| Flyway | 启动自动迁移 | V1→V5 全部成功 |

### 契约与迁移哈希（与基线一致）

| 文件 | 实测前 16 位 | 基线 | 结论 |
| --- | --- | --- | --- |
| `openapi.yaml` | `36bd7a03a184734c` | `36bd7a03a184734c` | ✅ 未改 |
| `V1__init_schema.sql` | `620ad94bb6cf96b2` | `620ad94bb6cf96b2` | ✅ 未改 |
| `V2__seed_reference_data.sql` | `8a5f22d53904761a` | `8a5f22d53904761a` | ✅ 未改 |
| `V3__seed_development_data.sql` | `ab3c9c105aed2eea` | `ab3c9c105aed2eea` | ✅ 未改 |
| `V4__fix_review_window_index.sql` | `cbd952e089a2d0af` | `cbd952e089a2d0af` | ✅ 未改 |
| `V5__user_notification_settings.sql` | 新增 | 允许 V5+ | ✅ 合规 |

### 交付物清点

| 项 | 数量 | 说明 |
| --- | --- | --- |
| Entity 类 | **19** | 切片 1：7 + 切片 2：3 + 切片 3：9 |
| Repository 类 | **19** | 切片 1：7 + 切片 2：3 + 切片 3：9 |
| 切片1/2/3 Service 接口与 Controller 的 TODO | **0** | 已清理控制器与 Service 接口中的残留注释 |
| 切片1/2/3 ServiceImpl 的 `UnsupportedOperationException` | **0** | 仅 `InternalTaskServiceImpl` 剩 2 个切片 4 任务（`TODO(slice4)`，属预期） |
| 验收测试类 | 3 | Slice1 9 项 / Slice2 10 项 / Slice3 16 项 |

## 3. 本次修复的问题

| # | 问题 | 修复 |
| --- | --- | --- |
| 1 | 上传空文件返回 `VALIDATION_INVALID_PARAMETER`，而权威 `error-codes.md` 登记为 400 `FILE_EMPTY` | 新增 `ErrorCode.FILE_EMPTY(400)`，上传空文件改抛该码 |
| 2 | 单文件 >5MB 时容器在到达控制器前拒绝，返回 500/连接中断，不符合契约 422 `FILE_TOO_LARGE` | 容器上限调整为 10MB（业务仍按 5MB 判定），并新增 `MaxUploadSizeExceededException → 422 FILE_TOO_LARGE` 兜底 |
| 3 | `GET /api/v1/items/*` 通配把 `/items/mine` 也放行，未登录访问语义不一致 | 在通配放行前增加 `GET /api/v1/items/mine` 需认证规则 |
| 4 | 切片 1/2 Controller 残留 25 处 `TODO 下一步：实现业务逻辑` | 全部清理 |
| 5 | 切片 3 缺 9 个 Entity + 9 个 Repository（计划交接物） | 按 `V1` 实际列定义补齐 9+9，并映射核心查询 |
| 6 | 切片 1/2 无自动化验收测试；切片 3 幂等覆盖不全 | 新增并扩充验收测试：Slice1 9 项、Slice2 10 项、Slice3 16 项，合计 35 项 |
| 7 | 缺「业务事件清单」（E-10 交接物） | 新增 `docs/iteration3/BUSINESS-EVENTS.md`；代码临时按候选 A 发布事件，机制最终裁决仍以 `DEFINITIONS-AND-PROTOCOLS.md` §2.3 为准；切片 3 只发布事件、不写通知表 |
| 8 | 用户名未按契约校验字符集 | `RegisterRequest.username` 增加 `^[A-Za-z0-9_]+$` 校验 |
| 9 | 重复下架/重复上架返回 409，不符合 IDEM-A | `shelf`/`relist` 对已处于目标状态返回成功态 |
| 10 | 编辑商品未传描述会清空原描述；编辑区域未校验 | `description` 改为 `COALESCE`；新增区域启用与已勾选校验 |
| 11 | 管理员可发布商品/加购/下单/交换 | 交易写接口统一返回 `403 AUTH_FORBIDDEN_TRADING_AS_ADMIN` |
| 12 | 下单未校验订单区域与商品区域一致 | 增加 `422 TRADE_ZONE_MISMATCH` 校验 |
| 13 | 过期订单付款时取消与释放被回滚 | 超时取消改在 `REQUIRES_NEW` 事务提交后再返回冲突 |
| 14 | 缺 R-24 整笔作废 | `SwapService.voidActiveProposalsForItem` 作废提议并释放全部占用、重置双方交换包 |
| 15 | 交换包生命周期（反提案/接受/完成/作废）不完整 | 反提案、接受、完成、作废统一同步 proposer/target 两个交换包状态 |

## 4. 十项交接清单逐项结论（后端）

| # | 检查项 | 结论 | 证据 |
| --- | --- | --- | --- |
| 1 | 本地全量构建通过 | ✅ | BUILD SUCCESS |
| 2 | 应用可启动、健康检查通过 | ✅ | `/actuator/health` = UP |
| 3 | 交付标准逐项验证并留痕 | ✅ 后端 / ❌ 前端 | 35 项测试覆盖三片主流程；前端在独立仓 |
| 4 | 无未通过测试或编译错误 | ✅ | 35 / 35 通过 |
| 5 | 契约未被修改 | ✅ | openapi + V1–V4 哈希一致 |
| 6 | 未触碰归属范围之外的文件 | ⚠️ 无法机械核对 | 仓库无 `.git`；按改动清单人工核对（见 §7） |
| 7 | 提交信息规范、无 TODO 残留 | ✅ 切片 1–3 TODO / ⚠️ 提交信息 | 切片 1–3 TODO=0；无 `.git` 无法核对提交信息 |
| 8 | 已合并 main | ❌ 待人工 | 无 `.git`/远程，需在 GitHub 合并 |
| 9 | 下一片负责人完成代码审查 | ⬜ 待人工 | 需他人评审 |
| 10 | 口头交接完成 | ⬜ 待人工 | 需会议记录 |

## 5. 切片 3 验收要点复核

| 要点 | 结论 |
| --- | --- |
| 30 个 operationId 全部接入持久化、无占位异常 | ✅ |
| 下单即占用、占用/释放走切片 2 领域入口（E-02/E-04） | ✅ 无直接写 `items`/`item_occupations` |
| 30 分钟倒计时由服务端 `expiresAt`/`remainingSeconds` | ✅ |
| 并发不卖超、付款与超时互斥（条件更新） | ✅ `concurrentSubmitOnlyOneWin` |
| 取货点同区域、交换包 1–5 件、整包接受、反提案仅一轮、交换码一次性、72h 过期 | ✅ |
| 本片 7 个必填幂等接口 | ✅ 重放 + 同键异体覆盖 |
| 9 张独占表接入 | ✅ |
| R-24 整笔作废 | ✅ `voidActiveProposalsForItem` + 用例 |
| 订单区域与商品区域一致 | ✅ 422 `TRADE_ZONE_MISMATCH` + 用例 |
| 过期付款立即释放占用 | ✅ 独立事务提交 + 用例 |
| 切片 3 业务事件发布 | 临时按候选 A 实现：Spring `ApplicationEventPublisher`，覆盖订单/交换 16 个事件键；机制最终裁决见 `DEFINITIONS-AND-PROTOCOLS.md` §2.3 |

## 6. 必须由人工完成的事项（本代理无法代替）

| # | 事项 | 原因 | 建议动作 |
| --- | --- | --- | --- |
| 1 | 合并 main / PR | 仓库无 `.git`、无远程 | 在 GitHub 建 PR、评审后合并 |
| 2 | 下一片负责人 6 项合规审查 | 规则要求他人执行 | 按 `EXECUTION-CHECKLIST.md` §2 逐项审查 |
| 3 | 口头交接与签字 | 规则要求会议留痕 | 使用 `EXECUTION-CHECKLIST.md` §4 签字模板 |
| 4 | 前端页面与联调（切片 1/2/3 共 22+ 页面） | 前端在独立仓库 | 在前端仓库按其切片交付并回归 |
| 5 | Git 作者分布 / 越界 diff / 代提交核查 | 仓库无 `.git` | 合并前用 `git log`/`git diff --stat` 核对 |

## 7. 本次改动文件清单（用于越界核对）

**生产代码**
- `common/ErrorCode.java`（新增 `FILE_EMPTY`、`AUTH_FORBIDDEN_TRADING_AS_ADMIN`）
- `common/GlobalExceptionHandler.java`（新增上传超限 → 422）
- `config/SecurityConfig.java`（`/items/mine` 需认证）
- `dto/request/RegisterRequest.java`（用户名 `@Pattern`）
- `event/`：`BusinessEvent.java`、`BusinessEventKey.java`、`BusinessEventPublisher.java`（临时按候选 A 发布；机制待裁决）
- `service/impl/ItemServiceImpl.java`（下架/上架幂等、编辑描述与区域校验、管理员拦截）
- `service/impl/OrderServiceImpl.java`（区域校验、超时付款独立事务、管理员拦截、订单事件）
- `service/impl/CartServiceImpl.java`（管理员拦截）
- `service/impl/SwapServiceImpl.java`（R-24 整笔作废、交换包生命周期、管理员拦截、交换事件）
- `service/impl/InternalTaskServiceImpl.java`（超时/过期事件、双交换包重置）
- `service/`：`AuthService`、`UserService`、`DictionaryService`、`CartService`、`OrderService`、`SwapService`、`InternalTaskService`（清理 TODO；`SwapService` 新增整笔作废）
- `controller/AuthController.java`、`UserController.java`、`DictionaryController.java`、`ItemController.java`（清理 TODO 注释；ItemController 空文件错误码）
- `entity/`：`CartItemEntity`、`OrderEntity`、`OrderItemEntity`、`PaymentEntity`、`SwapBundleEntity`、`SwapBundleItemEntity`、`SwapProposalEntity`、`SwapProposalItemEntity`、`SwapCodeEntity`
- `repository/`：`CartItemRepository`、`OrderRepository`、`OrderItemRepository`、`PaymentRepository`、`SwapBundleRepository`、`SwapBundleItemRepository`、`SwapProposalRepository`、`SwapProposalItemRepository`、`SwapCodeRepository`
- `src/main/resources/application.yml`（multipart 上限 10MB）

**测试**
- `test/.../ApiTestSupport.java`（新增）
- `test/.../Iteration2Slice1AcceptanceTest.java`（9 项，含用户名格式）
- `test/.../Iteration2Slice2AcceptanceTest.java`（10 项，含下架/上架幂等、编辑语义、管理员拦截）
- `test/.../Iteration3AcceptanceTest.java`（16 项，含区域校验、过期付款释放、整笔作废、管理员交易拦截）

**文档**
- `docs/iteration3/BUSINESS-EVENTS.md`（新增）
- `docs/iteration3/CLOSURE-REPORT-SLICE1-3.md`（本文件）

## 8. 已知偏差与风险

1. **持久化实现方式**：切片 3 服务层沿用 `JdbcTemplate`（与切片 2 现状一致）；本次已补齐 9 个 Entity + 9 个 Repository 以匹配计划交接物，但服务层未强制改为经由 Repository。若评审要求「服务必须只经 Repository」，需再做一轮受测重构。
2. **前端不在本仓**：本报告只对后端闭合负责；页面与联调需前端仓库证据。
3. **无 `.git`**：合并、评审、作者分布、越界 diff 无法本地验证，均列为待人工项。
4. **切片 4 任务占位**：`InternalTaskServiceImpl` 的 `runPenaltyAutoUnbanTask` / `runReviewWindowCloseTask` 仍抛 `TODO(slice4)`，属切片 4 范围，不影响前三片闭合。
5. **TODO 范围**：切片 1–3 的 Controller 与 Service 接口 TODO 已清零；剩余 TODO 均在切片 4 的 Admin/Report/Review/Notification 及通用层既定后续项。
