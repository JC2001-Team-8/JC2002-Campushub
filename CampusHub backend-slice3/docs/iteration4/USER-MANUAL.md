# 使用手册与演示

启动后访问`http://localhost:8080/slice4/index.html`，使用已有账号登录。令牌保存在当前浏览器会话中，退出清除。管理员导航仅对管理员显示，后端独立鉴权。

## 页面入口

路由前缀均为`/slice4/index.html#`，支持刷新和直接打开。

| 路由 | 功能 |
| --- | --- |
| `/notifications` | 通知、角标、逐条/全部已读 |
| `/items/123/report` | 举报商品123 |
| `/me/reports` | 我的举报及处理结果 |
| `/me/reviews` | 已公开的收到的评价 |
| `/me/penalties` | 处罚历史、申诉入口 |
| `/me/appeals` | 申诉进度和结论 |
| `/orders/123/reviews` | 订单123互评及截止时间 |
| `/admin` | 待处理事项总览 |
| `/admin/users` | 搜索、详情、封禁 |
| `/admin/items` | 按编号查看商品、下架、恢复 |
| `/admin/penalties` | 处罚历史、手动解除 |
| `/admin/appeals` | 处理申诉 |
| `/admin/reports` | 举报受理/驳回、跳转商品 |
| `/admin/audit-logs` | 原因、操作者、前后状态 |

页面提供分页、空状态、错误与追踪号；提交时禁用重复点击，网络重试保留同一幂等键。通知角标每30秒刷新，页面隐藏时暂停。

## 演示清单

1. 普通用户举报商品，在“我的举报”查看结论；卖家/第三方不能读取举报详情。
2. 管理员搜索用户，填写原因后封禁；重复封禁应冲突。
3. 受限用户仍可查看通知、处罚、订单和申诉。提交申诉后由管理员通过，立即恢复交易能力。
4. 建立包含两件商品的订单，下架其中一件：整单取消，目标商品保持BANNED，另一件恢复IN_SALE。
5. 建立并接受交换，下架任一商品：整笔作废，释放全部占用与包成员，双方收到通知。
6. 恢复商品、查看审计。恢复不重建已作废交易。
7. 完成订单后进入订单互评。双方均已评或窗口到期前不公开对方评价，“收到的评价”不能绕过此限制。
8. 检查通知已读和未读角标；不能修改他人的通知。

## 定时任务

每分钟自动执行，内部接口需要`X-Internal-Token`；普通JWT无系统权限。

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/v1/internal/tasks/penalty-auto-unban -Headers @{'X-Internal-Token'=$env:APP_INTERNAL_TOKEN}
```

其他任务名：`order-timeout-release`、`swap-proposal-expire`、`review-window-close`。到期边界由`Iteration4AcceptanceTest`构造，无需等候真实72小时。
