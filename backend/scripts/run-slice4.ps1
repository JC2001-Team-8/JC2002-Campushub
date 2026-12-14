param([switch]$TestsOnly,[string]$MavenExecutable='mvn',[int]$DatabasePort=55432,[int]$ServerPort=8080)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
Push-Location $projectRoot
try {
    & docker info --format '{{.ServerVersion}}'
    if($LASTEXITCODE -ne 0){throw '请先启动 Docker Desktop。'}
    $container='campushub-slice4-postgres'
    $existing=& docker ps -a --filter "name=^/$container$" --format '{{.Names}}'
    if($existing -eq $container){& docker start $container | Out-Null}
    else {& docker run -d --name $container -p "${DatabasePort}:5432" -e POSTGRES_DB=campus_trade -e POSTGRES_USER=campus_trade -e POSTGRES_PASSWORD=campus_trade postgres:15 | Out-Null}
    if($LASTEXITCODE -ne 0){throw 'PostgreSQL 容器启动失败。'}
    $ready=$false
    for($attempt=0;$attempt -lt 45;$attempt++){
        & docker exec $container pg_isready -U campus_trade -d campus_trade 2>$null | Out-Null
        if($LASTEXITCODE -eq 0){$ready=$true;break}
        Start-Sleep -Seconds 1
    }
    if(-not $ready){throw 'PostgreSQL 未在45秒内就绪。'}
    $env:SPRING_DATASOURCE_URL="jdbc:postgresql://localhost:${DatabasePort}/campus_trade"
    $env:SPRING_DATASOURCE_USERNAME='campus_trade'
    $env:SPRING_DATASOURCE_PASSWORD='campus_trade'
    if(-not $env:APP_JWT_SECRET){$env:APP_JWT_SECRET=[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N')}
    if(-not $env:APP_INTERNAL_TOKEN){$env:APP_INTERNAL_TOKEN=[guid]::NewGuid().ToString('N')}
    & $MavenExecutable -B -ntp clean package
    if($LASTEXITCODE -ne 0){throw '构建或集成测试失败，请查看 target/surefire-reports。'}
    if($TestsOnly){Write-Host '构建与测试已通过。';return}
    Write-Host "页面地址：http://localhost:$ServerPort/slice4/index.html"
    & java -jar target/campus-trade.jar "--server.port=$ServerPort"
    if($LASTEXITCODE -ne 0){throw '应用启动失败。'}
} finally {Pop-Location}
