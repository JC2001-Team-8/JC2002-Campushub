param([Parameter(Mandatory=$true)][ValidatePattern('^[A-Za-z0-9_]{3,32}$')][string]$Username,[int]$ServerPort=8080)
$ErrorActionPreference='Stop'
$securePassword=Read-Host '本地管理员密码（至少8位）' -AsSecureString
$password=[System.Net.NetworkCredential]::new('', $securePassword).Password
if($password.Length -lt 8){throw '密码至少8位。'}
$body=@{username=$Username;password=$password;nickname='本地管理员'} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "http://localhost:$ServerPort/api/v1/auth/register" -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body)) | Out-Null
$password=$null
$body=$null
# The username is quoted as a psql SQL literal, never interpolated into SQL.
$query="UPDATE users SET role='ADMIN',version=version+1 WHERE username=:'bootstrap_username' AND role='USER' AND status='ACTIVE';"
$query | & docker exec -i campushub-slice4-postgres psql -U campus_trade -d campus_trade -v ON_ERROR_STOP=1 -v "bootstrap_username=$Username"
if($LASTEXITCODE -ne 0){throw '本地管理员初始化失败。注册账号仍为普通用户。'}
Write-Host '本地管理员已创建，请在页面中登录。'
