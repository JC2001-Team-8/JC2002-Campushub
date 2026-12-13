# CampusHub 浏览器补测 · 2026-12-13

[32 项测试判定](coverage.csv) · [缺陷跟踪](Bug-Tracking.csv)

通过 14，失败 4，部分验证 11，受阻 3。按浏览器主步骤计数。原始记录见 workflows.csv。历史集成测试使用主线 9aa071c，浏览器使用本地 8444 演示实例，数据由 0d861a05 初始化。复测沿用该实例，未单独锁定热更新后的前端版本。

订单 12 验证的是顺序占用与释放，真正并发另见 S3-03。订单 11 的支付被账号限制优先拦截。交换 1 的预置收纳盒仍占用，需要对比新提议。不能用历史后端结果替代网页验收。

## 截图索引

截图来自复查时的实际页面。图 09–11 底部可能短暂保留上一步的加购提示，判定以页面主体为准。未截图的步骤依据当时读取的页面文本记录。

- [01-order7](screenshots/01-order7.jpg) 订单 7 已完成，双方五星互评
- [02-order8](screenshots/02-order8.jpg) 订单 8 两件商品合计 144 元，已取消
- [03-listings](screenshots/03-listings.jpg) 卖家列表教材仍为 Active，可用数 0
- [04-swap3](screenshots/04-swap3.jpg) 交换 3 的双方商品和版本，截图避开交换码
- [05-received](screenshots/05-received.jpg) Alice 收到的评价列表
- [06-self-cart](screenshots/06-self-cart.jpg) 本人商品加购拦截
- [07-sold](screenshots/07-sold.jpg) 商品 22 的 SOLD 记录。底部为上一步自购提示
- [08-resale](screenshots/08-resale.jpg) Bob 加购已售教材被拒
- [09-cancel](screenshots/09-cancel.jpg) 订单 9 已取消
- [10-reject](screenshots/10-reject.jpg) 交换 1 已拒绝。占用状态另见测试表
- [11-denied](screenshots/11-denied.jpg) 普通账号进入后台被拒
- [12-appeals](screenshots/12-appeals.jpg) 申诉 2 通过、申诉 1 和 3 驳回
- [13-audit](screenshots/13-audit.jpg) 治理操作及申诉审计记录
