param([int]$ExpectedTests=55)
$ErrorActionPreference='Stop'
$projectRoot=Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) 'backend'
$reportDir=Join-Path $projectRoot '.slice4-verification'
$composeFile=Join-Path $projectRoot 'compose.slice4-test.yml'
$projectName='campushub-slice4-check'
$startedAt=[DateTime]::UtcNow
$exitCode=1
$composeStarted=$false
New-Item -ItemType Directory -Path $reportDir -Force | Out-Null
$logPath=Join-Path $reportDir 'test-run.log'
$summaryPath=Join-Path $reportDir 'last-run.json'
$summary=@{startedAtUtc=$startedAt.ToString('o');finishedAtUtc=$null;passed=$false;exitCode=1;tests=0;failures=0;errors=0;skipped=0;reports=@();message='测试尚未完成'}
Push-Location $projectRoot
try {
    & docker info --format '{{.ServerVersion}}'
    if($LASTEXITCODE -ne 0){throw '当前终端无法连接Docker。请确认Docker Desktop已启动，并从你自己的PowerShell运行此脚本。'}
    & docker compose version
    if($LASTEXITCODE -ne 0){throw '需要Docker Compose，请使用Docker Desktop自带的Compose。'}
    & docker compose --ansi never -p $projectName -f $composeFile config --quiet
    if($LASTEXITCODE -ne 0){throw '测试环境配置校验失败。'}
    # Remove stale reports only inside this project's generated target directory.
    $testReports=Join-Path $projectRoot 'target/surefire-reports'
    if(Test-Path -LiteralPath $testReports){
        $absolute=[IO.Path]::GetFullPath($testReports)
        $expected=[IO.Path]::GetFullPath((Join-Path $projectRoot 'target'))+[IO.Path]::DirectorySeparatorChar
        if(-not $absolute.StartsWith($expected,[StringComparison]::OrdinalIgnoreCase)){throw '测试报告目录不在项目target内。'}
        Remove-Item -LiteralPath $absolute -Recurse -Force
    }
    Write-Host "开始完整构建和 $ExpectedTests 项测试。首次下载镜像及依赖可能需要一些时间。"
    $composeStarted=$true
    $nativePreference=$ErrorActionPreference
    $ErrorActionPreference='Continue'
    try {
        & docker compose --ansi never -p $projectName -f $composeFile up --force-recreate --abort-on-container-exit --exit-code-from tests 2>&1 | Tee-Object -FilePath $logPath
        $exitCode=$LASTEXITCODE
    } finally {$ErrorActionPreference=$nativePreference}
    $reports=@()
    if(Test-Path -LiteralPath $testReports){
        foreach($file in Get-ChildItem -LiteralPath $testReports -Filter 'TEST-*.xml'){
            [xml]$xml=Get-Content -LiteralPath $file.FullName -Raw -Encoding UTF8
            $suite=$xml.testsuite
            $reports+=@{name=[string]$suite.name;tests=[int]$suite.tests;failures=[int]$suite.failures;errors=[int]$suite.errors;skipped=[int]$suite.skipped}
        }
    }
    foreach($report in $reports){
        $summary.tests+=$report.tests;$summary.failures+=$report.failures;$summary.errors+=$report.errors;$summary.skipped+=$report.skipped
    }
    $summary.reports=$reports
    $names=@($reports | ForEach-Object {$_.name})
    $hasSuites=($names -contains 'com.jc2001.campustrade.Iteration3AcceptanceTest') -and ($names -contains 'com.jc2001.campustrade.Iteration4AcceptanceTest')
    $summary.passed=($exitCode -eq 0 -and $summary.tests -eq $ExpectedTests -and $summary.failures -eq 0 -and $summary.errors -eq 0 -and $summary.skipped -eq 0 -and $hasSuites)
    if($summary.passed){$summary.message='完整构建与全部测试通过'}
    else {$summary.message='测试没有全部通过，请查看test-run.log与target/surefire-reports';if($exitCode -eq 0){$exitCode=1}}
} catch {
    $summary.message=$_.Exception.Message
    $_ | Out-String | Add-Content -LiteralPath $logPath
    Write-Warning $summary.message
    $exitCode=1
} finally {
    if($composeStarted){
        # Only this dedicated test project is stopped; keep its Maven cache volume.
        $nativePreference=$ErrorActionPreference
        $ErrorActionPreference='Continue'
        try {
            & docker compose --ansi never -p $projectName -f $composeFile down 2>&1 | Add-Content -LiteralPath $logPath
            if($LASTEXITCODE -ne 0){Write-Warning '测试环境未能自动停止，请检查日志。'}
        } finally {$ErrorActionPreference=$nativePreference}
    }
    $summary.finishedAtUtc=[DateTime]::UtcNow.ToString('o')
    $summary.exitCode=$exitCode
    $summary | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $summaryPath -Encoding UTF8
    Pop-Location
}
Write-Host $summary.message
Write-Host "结果文件：$summaryPath"
Write-Host "完整日志：$logPath"
if(-not $summary.passed){throw '验证未通过。把运行结果告诉我，我会继续排查；不要将此版本标记为验收通过。'}
