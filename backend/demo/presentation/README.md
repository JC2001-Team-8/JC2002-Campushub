# CampusHub 课堂演示环境

需要 PostgreSQL 15、JDK 17 或 21、Maven，以及前端所需的 Node.js 和 pnpm。以下命令在 Windows PowerShell 中执行。端口为 React 8444、Spring Boot 8081 和 PostgreSQL 5432。

## 1. 创建本地演示库

在 PostgreSQL 的 `psql` 中以本机管理员登录。若已有应用角色 `campus_trade`，直接创建数据库。若已有同名演示库，先检查 flyway_schema_history。若已执行旧版 V7__presentation_catalogue.sql，请保留旧库，在独立 PostgreSQL 实例创建同名空库演示，避免与主线 V7__revoked_tokens.sql 冲突。不要删除旧库或手动更改迁移历史。

```sql
CREATE ROLE campus_trade LOGIN;
\password campus_trade
CREATE DATABASE campus_trade_demo OWNER campus_trade;
```

`\password` 会提示隐藏输入本机自选的数据库密码。仓库既不需要你的 PostgreSQL 管理员密码，也不需要数据库备份。

## 2. 启动后端并准备课堂账号

在新 PowerShell 中进入 `backend` 目录。Windows 正在运行同路径下的旧 JAR 时，先停止那一份后端再重新打包。

```powershell
mvn -DskipTests package
$storage = Join-Path $env:LOCALAPPDATA 'CampusHub\presentation-uploads'
$covers = Join-Path $storage 'presentation'
New-Item -ItemType Directory -Force $covers | Out-Null
Copy-Item -Force './demo/presentation/photos/*.jpg' $covers
$env:APP_STORAGE_LOCAL_DIR = $storage

$env:SPRING_DATASOURCE_URL = 'jdbc:postgresql://127.0.0.1:5432/campus_trade_demo'
$env:SPRING_DATASOURCE_USERNAME = 'campus_trade'
$env:SPRING_FLYWAY_LOCATIONS = 'classpath:db/migration,classpath:db/demo-migration'
$env:SERVER_ADDRESS = '127.0.0.1'
$env:SERVER_PORT = '8081'
$env:APP_TASKS_ENABLED = 'false'
$env:APP_JWT_SECRET = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
$secret = Read-Host 'PostgreSQL application password (campus_trade)' -AsSecureString
try {
    $env:SPRING_DATASOURCE_PASSWORD = [Net.NetworkCredential]::new('', $secret).Password
    Start-Process java.exe -ArgumentList '-jar target/campus-trade.jar'
    Read-Host 'Wait for the backend to start, then press Enter'
    $health = Invoke-RestMethod 'http://127.0.0.1:8081/actuator/health' -TimeoutSec 10
    if ($health.status -ne 'UP') { throw 'Demo backend is not ready' }
    ./demo/presentation/Initialize-DemoAccounts.ps1
} finally {
    Remove-Item Env:SPRING_DATASOURCE_PASSWORD
    $secret.Dispose()
}
```

账号脚本提示为 Admin、Alice、Bob 和 Carol 选择本机课堂密码。每个密码需为 8–64 个字符并含英文字母和数字，UTF-8 长度不超过 72 字节。它只填充 V3 中的占位密码哈希，保留现库已设置的密码。Carol 保留 V3 的受限状态。

V9 是显式启用的演示迁移。请在每次启动演示后端时设置上述 Flyway 路径。它根据商品标题和卖家识别现有数据，保留价格和商品状态，只补齐缺少的商品及对应首图。已有其他首图时会中止并回滚。原有 V1–V8 适用于普通开发环境。

## 3. 通过真实接口建立演示交易

后端运行后，在后端目录执行。脚本会提示输入 Alice、Bob、Admin 的本机课堂密码。

```powershell
./demo/presentation/Initialize-DemoTrades.ps1
```

全新环境包含 4 个用户、21 条商品记录、6 个订单和 3 条交换提议。21 条记录包含 9 件早期示例和 12 件课堂商品。脚本通过 Bob 的正常下架接口隐藏早期水壶示例。8 件普通商品在售，另 4 件被订单或交换占用。现库有用户后续交易时，首页在售数会随实际库存变化。

订单和交换由现有 API 建立。顺序重跑脚本会查找既有记录，可从已完成的步骤继续。脚本保留更晚的有效状态。待接受的提议有系统期限，请在课堂前核查 Bob 仍可接受。可在独立演练环境追加 `-RehearseSwap` 来完整执行交换，该模式会实际完成交换并占用商品生命周期。

## 4. 启动前端并进行课堂展示

在另一 PowerShell 窗口进入 `frontend`。

```powershell
pnpm install --frozen-lockfile
$env:VITE_BACKEND_URL = 'http://127.0.0.1:8081'
pnpm exec vite --host 127.0.0.1 --port 8444 --strictPort
```

打开 [课堂演示站](http://127.0.0.1:8444/)。可以用不同浏览器会话分别登录买卖双方。

- Bob 的购买订单及 Alice 的出售订单均可查看科学计算器（¥39，已付款），由 Alice 点击交付。笔记本支架（¥32，已交付）可由 Bob 确认收货。
- Alice 的交换包含桌游。Bob 打开收到的提议并接受。在提议详情中读取交换码后核销，再分别用 Alice 和 Bob 确认。
- Admin 可打开管理页核对用户和举报。
- 12 张图片通过后端的 `/static/uploads/presentation/` 提供。照片目录与 V9 一并从 GitHub 获取。现库中没有首图的旧示例仍使用项目原有占位机制。

参阅[数据库审计与验收](AUDIT.md)。
