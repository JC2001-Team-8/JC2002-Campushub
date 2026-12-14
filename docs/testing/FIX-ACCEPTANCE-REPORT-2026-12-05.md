# CampusHub 切片 1–3 修复与验收报告

| 项目 | 内容 |
| --- | --- |
| 日期 | 2026-12-05 |
| 范围 | 后端切片 1–3 + 前端切片 1–3 部分联调；**不包含切片四实现** |
| 修复依据 | 上一轮只读验收报告中的阻断/高风险/中风险问题 |
| 结论 | 阻断缺陷已修复；后端 36 项测试通过，前端构建与类型检查通过，后端健康检查 200 |

---

## 1. 本次修改文件

| 文件 | 修改内容 |
| --- | --- |
| `CampusHub backend-slice3/src/main/java/com/jc2001/campustrade/service/impl/SwapServiceImpl.java` | 反提案改用 `targetItemIds`；过期提议拦截；完成态交换包物品展示；已完成交换包删除保护 |
| `CampusHub backend-slice3/src/test/java/com/jc2001/campustrade/Iteration3AcceptanceTest.java` | 反提案默认场景回归；过期提议接受拦截；完成态交换包物品断言 |
| `CampusHub frontend/src/App.tsx` | 成色枚举映射；API 模式订单过期状态；订单评价隐藏；交换评价本地已评价标记；后端断连提示 |
| `CampusHub frontend/src/api.ts` | 取消订单备注改为可读文本 |

未修改：`openapi.yaml`、`V1–V4` 迁移、切片四相关 Controller/Service。

---

## 2. 修复明细

### 2.1 反提案（阻断项）

修复前：

- 后端完全忽略契约必填的 `targetItemIds`；
- 反提案会把原提议的全部物品再次占用；
- 前端默认反提案（目标方拿原目标商品作为出价）会触发重复占用/唯一约束，默认流程失败；
- 未被请求的物品也会被长期锁定。

修复后：

- 以 `targetItemIds` 作为新提议的 `want` 物品；
- 仅占用「反提案交换包内物品 + `targetItemIds`」；
- 校验 `targetItemIds` 必须属于原提议发起方、存在于原提议中、处于 `IN_SALE`、且与原提议同区域；
- 校验反提案交换包归属、状态、区域；
- 未在 `targetItemIds` 中的原提议物品会被释放。

回归测试覆盖：

- 默认反提案场景：`bundleB = [b1]`，原提议目标也是 `b1`；
- 断言新提议 `wantItems` 只包含请求的 `a1`；
- 断言未被请求的 `a2` 回到 `IN_SALE`；
- 断言原提议变为 `COUNTERED`；
- 断言第二轮反提案返回 409 `SWAP_COUNTER_NOT_ALLOWED`。

### 2.2 过期提议不可再操作

修复前：定时任务执行前，PENDING 但已过期的提议仍可被接受/拒绝/反提案/取消。

修复后：

- `acceptSwapProposal` / `rejectSwapProposal` / `counterSwapProposal` / `cancelSwapProposal` 均增加 `expires_at` 校验；
- 过期操作返回 409 `SWAP_PROPOSAL_ALREADY_FINALIZED`；
- 提议详情中的 `canAccept` / `canReject` / `canCounter` / `canCancel` 在过期后统一为 `false`；
- 新增测试：过期提议在定时任务执行前接受返回 409，执行过期任务后释放全部占用。

### 2.3 交换完成后交换包物品为空

修复前：

- 完成交换时交换包物品状态改为 `COMPLETED`；
- 详情查询只读取 `ACTIVE`，导致完成后的交换包/提议详情物品列表为空。

修复后：

- 交换包详情与物品数量统计纳入 `ACTIVE` 和 `COMPLETED`；
- 完成后仍可展示双方交易物品；
- 新增断言：完成后 `offerBundle.items` 与交换包 `items` 数量正确。

### 2.4 已完成交换包不可删除

修复后：

- 删除 `COMPLETED` 交换包返回 409 `SWAP_BUNDLE_STATUS_NOT_EDITABLE`；
- 保持 `IN_SWAP` / `OCCUPIED` 返回 `SWAP_BUNDLE_LOCKED`。

### 2.5 前端成色映射

修复前：

- `New`、`Used` 无映射，统一回退为 `LIKE_NEW`；
- 编辑后端 “全新” 商品会静默变成 “几乎全新”。

修复后：

- `New → BRAND_NEW`
- `Like New → LIKE_NEW`
- `Good → LIGHTLY_USED`
- `Fair → WELL_USED`
- `Used → DEFECTIVE`
- 后端中文成色回显为对应 UI 选项；
- 编辑旧演示数据中的 `Like new` / `Excellent` / `Poor` 也会归一化到合法选项。

### 2.6 后端模式下订单状态以前端为准的问题

修复前：

- 前端每秒把超过 `expiresAt` 的订单直接置为 `Expired` 并写 localStorage，即使已连接后端；
- 可能出现前端已过期、后端仍 `PENDING_PAYMENT` 的不一致。

修复后：

- 后端模式下只更新倒计时 `now`，不修改订单状态；
- 订单超时状态由后端定时任务推进；
- 演示模式下保留原有本地过期逻辑。

### 2.7 订单评价与交换评价展示

- 订单评价接口属于切片四：后端模式下不再展示订单评价入口，避免提交到本地 demo；
- 交换评价成功后，本地同步一条“已评价”记录，详情页立即显示“You reviewed this exchange”，避免重复提交；
- 账户菜单明确提示：治理、通知、订单评价尚未接入，仍为本地演示。

### 2.8 后端断连提示

- 初始化时若后端字典接口不可用，显示顶部提示：
  “无法连接后端，当前为本地演示模式；购物车、订单、交换不会写入数据库。”
- 避免把“后端未启动”误判为联调成功。

---

## 3. 验证结果（本机已执行）

环境：

- JDK 11.0.32.1（Temurin）
- Maven 3.10.2（Homebrew 安装）
- PostgreSQL 15.20，本地库 `campus_trade`
- Node.js 24.21.0，pnpm
- macOS

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 后端测试 | `mvn -B -ntp test` | `Tests run: 36, Failures: 0, Errors: 0, Skipped: 0` |
| 后端打包 | `mvn -B -ntp -DskipTests package` | `BUILD SUCCESS`，产物 `target/campus-trade.jar` |
| 启动与健康检查 | `java -jar target/campus-trade.jar` + `curl /actuator/health` | HTTP 200，`{"status":"UP","groups":["db-readiness","liveness","readiness"]}` |
| 公开接口 | `GET /api/v1/items?page=0&size=1` | HTTP 200 |
| 前端构建 | `pnpm build` | 成功，生成 `dist/assets/index-*.js` |
| 前端类型检查 | `pnpm exec tsc --noEmit` | 退出码 0，无类型错误 |
| 代码差异检查 | `git diff --check` | 无空白错误 |

后端测试分布：

- `Iteration2Slice1AcceptanceTest`：9 项
- `Iteration2Slice2AcceptanceTest`：10 项
- `Iteration3AcceptanceTest`：17 项
- 合计 36 项

---

## 4. 终端验收命令

### 4.1 前置检查

```bash
pg_isready -h localhost -p 5432
PGPASSWORD=campus_trade psql -h localhost -U campus_trade -d campus_trade -c "select current_database(), current_user;"
```

预期：`accepting connections`，并输出 `campus_trade | campus_trade`。

如果本机没有数据库：

```bash
# 以本机 PostgreSQL 超级用户执行一次
psql -U postgres -c "CREATE USER campus_trade WITH PASSWORD 'campus_trade';"
psql -U postgres -c "CREATE DATABASE campus_trade OWNER campus_trade;"
```

### 4.2 后端测试与启动

```bash
cd "/Users/god-come/Desktop/CampusHub/CampusHub backend-slice3"
export JAVA_HOME=$(/usr/libexec/java_home -v 11)
java -version
mvn -v

# 跑全部 36 项验收测试
mvn -B -ntp test

# 打包
mvn -B -ntp -DskipTests package

# 启动后端（占用 8080）
java -jar target/campus-trade.jar
```

另开一个终端检查健康状态：

```bash
curl -fsS http://localhost:8080/actuator/health
curl -fsS "http://localhost:8080/api/v1/items?page=0&size=1"
```

预期：

```json
{"status":"UP","groups":["db-readiness","liveness","readiness"]}
```

### 4.3 前端构建与启动

```bash
cd "/Users/god-come/Desktop/CampusHub/CampusHub frontend"
pnpm install
pnpm exec tsc --noEmit
pnpm build

# 启动开发服务器（8443），/api 会代理到 localhost:8080
pnpm dev -- --host 0.0.0.0 --port 8443
```

浏览器打开：

```text
http://localhost:8443
```

### 4.4 浏览器验收主流程

前置：

- 后端已启动，前端顶部**不应出现**“无法连接后端”提示；
- 账户菜单显示 “Backend session”。

3A 购买链路：

1. 注册账号 A（卖家）和账号 B（买家）。
2. A 发布一件商品，成色分别测试 `New`、`Used`，确认后端成色不被错误写成 `LIKE_NEW`。
3. B 加购 → Checkout → 模拟付款。
4. B 选择取货点 → A 标记交付 → B 确认收货。
5. 预期：订单完成，商品状态 `SOLD`。

3B 交换链路：

1. A、B 各创建一个 1–5 件商品的交换包。
2. A 用交换包向 B 的商品发起提议。
3. B 整包接受，双方看到同一个交换码。
4. 任一方核销交换码；双方分别确认。
5. 预期：交换完成，双方物品显示 `SOLD`，详情页仍能看到交换物品。
6. 双方提交交换评价；提交后立即显示已评价。

3B 反提案（本次重点回归）：

1. A 用自己的交换包向 B 的商品 `b1` 发起提议。
2. B 打开提议 → Make a Counteroffer，保持默认出价（B 给出 `b1`）。
3. 选择 A 的任意一件或多件商品作为请求。
4. 发送反提案。
5. 预期：反提案成功；新提议的请求物品只包含 B 勾选的商品；未被请求的 A 商品回到 `IN_SALE`；`b1` 不会被重复占用。

### 4.5 过期提议手工验证

先创建一条提议，然后把它改成已过期：

```bash
PGPASSWORD=campus_trade psql -h localhost -U campus_trade -d campus_trade \
  -c "UPDATE swap_proposals SET expires_at = now() - interval '1 minute' WHERE id = <提议ID>;"
```

在页面刷新提议详情：

- 预期：接受/拒绝/反提案/取消按钮不再显示；
- 若直接调用接受接口，返回 409 `SWAP_PROPOSAL_ALREADY_FINALIZED`。

手工执行过期任务：

```bash
curl -fsS -X POST http://localhost:8080/api/v1/internal/tasks/swap-proposal-expire \
  -H "X-Internal-Token: CHANGE_ME_dev_only_internal_token"
```

预期：

- 返回 `processed >= 1`；
- 提议状态变为 `EXPIRED`；
- 双方商品恢复 `IN_SALE`。

### 4.6 一键检查接口契约哈希

```bash
cd "/Users/god-come/Desktop/CampusHub/CampusHub backend-slice3"
shasum -a 256 docs/iteration1/design/openapi.yaml | cut -c1-16
shasum -a 256 src/main/resources/db/migration/V1__init_schema.sql | cut -c1-16
```

预期：

```text
36bd7a03a184734c
620ad94bb6cf96b2
```

---

## 5. 仍未覆盖/已知限制

| 项 | 说明 |
| --- | --- |
| 切片四 | Admin、举报、申诉、通知、订单评价、处罚自动解封仍未实现；按本次要求未继续推进 |
| 前端治理页面 | 后端模式下仍为本地演示数据，但已在账户菜单明确提示 |
| 订单倒计时 | 仍以服务端 `expiresAt` + 本机时钟递减展示；状态已改为后端权威 |
| `PageResult` 字段 | 同时输出 `items/total` 与契约别名 `content/totalElements`，属于已知低风险契约偏差 |
| 交换码生成重试 | `issueCode` 在唯一键冲突后的 PostgreSQL 事务重试仍属低概率风险 |
| 前端自动化 | 前端仅有构建/类型检查，无浏览器 E2E 自动化；建议按第 4.4 节人工回归 |
| R-24 生产触发 | 整笔作废方法已实现并有测试，实际触发点仍在切片四管理员下架联动 |

---

## 6. 最终结论

- 上一轮的阻断缺陷（反提案）已修复并有默认场景回归测试；
- 过期提议、完成态交换包展示、前端成色映射、API 模式订单过期、断连提示已修复；
- 后端 36 项测试、前端构建与类型检查、后端健康检查均通过；
- 切片四未推进，属于本次明确排除范围。

当前切片 1–3 的静态与自动化验收可以判定为通过；浏览器端建议按第 4.4 节再做一次人工主流程验收。
