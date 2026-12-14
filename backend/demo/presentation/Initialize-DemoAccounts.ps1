param(
    [hashtable]$Credentials,
    [string]$JarPath = (Join-Path $PSScriptRoot '../../target/campus-trade.jar')
)

$ErrorActionPreference = 'Stop'
if (!$env:SPRING_DATASOURCE_PASSWORD) {
    throw 'Set SPRING_DATASOURCE_URL, SPRING_DATASOURCE_USERNAME and SPRING_DATASOURCE_PASSWORD for the demo database first.'
}

$jar = (Resolve-Path -LiteralPath $JarPath).Path
$temp = Join-Path ([IO.Path]::GetTempPath()) ("campushub-demo-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $temp | Out-Null
$accountVariables = @()
try {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [IO.Compression.ZipFile]::OpenRead($jar)
    try {
        $dependencies = @($zip.Entries | Where-Object { $_.FullName -match '^BOOT-INF/lib/(postgresql|spring-jcl|spring-security-crypto)-[^/]+[.]jar$' })
        if ($dependencies.Count -ne 3) { throw 'Could not find the JDBC and BCrypt dependencies in the packaged backend' }
        foreach ($entry in $dependencies) {
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $temp $entry.Name))
        }
    } finally { $zip.Dispose() }

    foreach ($username in 'admin','alice','bob','carol') {
        $provided = $Credentials -and $Credentials.ContainsKey($username)
        $secret = if ($provided) { $Credentials[$username] } else {
            Read-Host "Choose a local classroom password for $username" -AsSecureString
        }
        $name = 'CAMPUSHUB_DEMO_' + $username.ToUpperInvariant()
        $accountVariables += $name
        try {
            [Environment]::SetEnvironmentVariable($name, [Net.NetworkCredential]::new('', $secret).Password)
        } finally { if (!$provided) { $secret.Dispose() } }
    }
    & java -cp "$temp/*" (Join-Path $PSScriptRoot 'PrepareDemoAccounts.java')
    if ($LASTEXITCODE -ne 0) { throw 'Classroom account initialization failed' }
} finally {
    foreach ($name in $accountVariables) { [Environment]::SetEnvironmentVariable($name, $null) }
    foreach ($file in (Get-ChildItem -LiteralPath $temp -File)) { Remove-Item -LiteralPath $file.FullName }
    Remove-Item -LiteralPath $temp
}
