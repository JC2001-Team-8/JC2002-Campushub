> 2026-12-07: integrated with latest slice3; clean package and all 54 integration tests passed (0 failures/errors/skips). See [INTEGRATION-STATUS.md](INTEGRATION-STATUS.md) and test-results.json. Frontend/browser integration is still pending.

# 切片4：治理与最终集成

基于 `feat/slice3` 提交 `c47f75654b9bc76d260d315a2850abfaec6a8abb`。2026-12-04已完成完整构建，28项集成测试全部通过；浏览器人工验收与GitHub提交待完成，见 `ACCEPTANCE-REPORT.md` 和 `test-results.json`。

## 功能

- 28个冻结operationId：Admin 17、Report 3、Review 3、Notification 3、Internal 2。
- 六个持久化投影与仓储：reviews、reports、penalties、appeals、notifications、audit_logs。
- 固定72小时封禁、申诉、手动/自动解封、处罚历史、审计与字典。
- 下架联动取消整单或作废整笔交换，释放物品和交换包成员；恢复检查占用冲突。
- 订单互评、交换评价统一归属切片4、双方评价隐藏、7天窗口关闭。
- 提交后通知、事件去重、通知开关、强制治理通知、查询和已读。
- 每分钟运行四个任务，`APP_TASKS_ENABLED=false`可关闭。
- 同源静态页面，无需npm安装。18项新集成测试，加原有10项共28项。

## 只用Docker执行完整验证（推荐）

不需要在电脑上安装Maven或Java。打开Docker Desktop后，从你自己的PowerShell运行：

```powershell
.\scripts\verify-slice4-docker.ps1
```

如果Windows禁止执行PowerShell脚本，可在项目目录直接运行，无需修改系统策略：

```powershell
docker compose --ansi never -p campushub-slice4-check -f compose.slice4-test.yml up --force-recreate --abort-on-container-exit --exit-code-from tests
```

直接运行Compose不会生成脚本的last-run.json，需检查target/surefire-reports中的实际XML；测试完成后可用以下命令清理本次测试容器和网络（保留Maven缓存）：

```powershell
docker compose -p campushub-slice4-check -f compose.slice4-test.yml down
```


脚本使用独立的测试项目启动JDK 11、Maven和PostgreSQL 15，执行原有10项与新增18项共28项测试。数据库在临时容器内，不映射电脑端口，不使用或清空现有业务数据库。测试结束后停止测试容器，保留Maven下载缓存。

运行结果写入`.slice4-verification/last-run.json`与`test-run.log`，详细测试结果保存在`target/surefire-reports/`。只有构建成功、两份测试类齐全、28项全部执行且没有失败、错误或跳过，脚本才显示通过。

## 本地启动

需要Docker Desktop、JDK 11或更新版本、Maven 3.8+。技术栈仍为Java 11、Spring Boot 2.7.18、PostgreSQL 15。

在项目根目录执行：

```powershell
.\scripts\run-slice4.ps1
```

Maven不在PATH时可指定IntelliJ内置Maven：

```powershell
.\scripts\run-slice4.ps1 -MavenExecutable 'E:\Java\IntelliJ IDEA 2026.2.2\plugins\maven-plugin\lib\maven3\bin\mvn.cmd'
```

脚本使用独立容器`campushub-slice4-postgres`和端口55432，先执行测试及打包，再启动应用。仅验证使用`-TestsOnly`。容器数据保留。

打开 `http://localhost:8080/slice4/index.html`，已有普通用户可直接登录。首次创建开发管理员：

```powershell
.\scripts\bootstrap-local-admin.ps1 -Username localadmin
```

脚本提示输入密码，通过冻结的注册接口创建普通账号，再仅在本地数据库中将该账号提权；不修改V3占位密码。普通用户通过`POST /api/v1/auth/register`注册，Swagger位于`/swagger-ui.html`。

## 合入已有仓库

增量补丁基于上述切片3提交：

```powershell
git switch -c feat/slice4-governance
git apply --check path/to/campushub-slice4.patch
git apply path/to/campushub-slice4.patch
mvn -B -ntp clean package
```

通过28项集成测试和人工页面验收后再提交PR。本次GitHub连接创建分支返回403，未推送、未创建PR、未合并main。

更多说明：`USER-MANUAL.md`、`DESIGN-NOTES.md`、`ACCEPTANCE-REPORT.md`。
