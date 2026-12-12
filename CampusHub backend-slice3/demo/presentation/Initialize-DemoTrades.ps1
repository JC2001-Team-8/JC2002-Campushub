param(
    [ValidateRange(1,65535)][int]$Port = 8081,
    [switch]$RehearseSwap,
    [hashtable]$Credentials
)

$ErrorActionPreference = 'Stop'
$base = "http://127.0.0.1:$Port/api/v1"

function Invoke-DemoApi($Path, $Token, $Method = 'GET', $Payload = $null) {
    $headers = @{}
    if ($Token) { $headers.Authorization = "Bearer $Token" }
    $request = @{ Uri = "$base$Path"; Method = $Method; Headers = $headers; TimeoutSec = 20; UseBasicParsing = $true }
    if ($Method -ne 'GET') { $headers['Idempotency-Key'] = [guid]::NewGuid().ToString() }
    if ($null -ne $Payload) {
        $request.ContentType = 'application/json; charset=utf-8'
        $request.Body = [Text.Encoding]::UTF8.GetBytes(($Payload | ConvertTo-Json -Depth 8 -Compress))
    }
    try {
        $response = Invoke-WebRequest @request
    } catch {
        $status = $_.Exception.Response.StatusCode
        throw "$Method $Path failed (HTTP $([int]$status)): $($_.ErrorDetails.Message)"
    }
    Write-Host "$Method $Path HTTP $($response.StatusCode)"
    ($response.Content | ConvertFrom-Json).data
}

function Connect-DemoAccount($Username) {
    $provided = $Credentials -and $Credentials.ContainsKey($Username)
    $credential = if ($provided) { $Credentials[$Username] } else {
        Read-Host "$Username classroom account password" -AsSecureString
    }
    try {
        $login = Invoke-DemoApi '/auth/login' $null POST @{
            username = $Username
            password = [System.Net.NetworkCredential]::new('', $credential).Password
        }
        $me = Invoke-DemoApi '/auth/me' $login.accessToken
        if ($me.username -ne $Username) { throw 'Unexpected authenticated user' }
        [pscustomobject]@{Token = $login.accessToken; Id = $me.id}
    } finally {
        if (!$provided) { $credential.Dispose() }
    }
}

function Get-PresentationItem($Owner, $Cover) {
    $overview = Invoke-DemoApi '/items/mine?page=0&size=100' $Owner
    $match = @($overview.items | Where-Object { $_.coverImageUrl -ceq "/static/uploads/presentation/$Cover.jpg" })
    if ($match.Count -ne 1) { throw "Expected one migrated item with cover $Cover" }
    if ($match[0].currency -ne 'CNY') { throw "Unexpected currency for $Cover" }
    $match[0]
}

function Initialize-Order($Product, [bool]$Deliver) {
    $summaries = (Invoke-DemoApi '/orders?page=0&size=100&role=BUYER' $bob).items
    $existing = @(
        foreach ($summary in $summaries) {
            $candidate = Invoke-DemoApi "/orders/$($summary.id)" $bob
            if ($candidate.items.itemId -contains $Product.id -and $candidate.status -notin 'CANCELLED','TIMEOUT_CANCELLED') {
                $candidate
            }
        }
    )
    if ($existing.Count -gt 1) { throw "Multiple orders already reference item $($Product.id)" }
    if ($existing.Count -eq 1) {
        $order = $existing[0]
    } else {
        $cart = Invoke-DemoApi '/cart' $bob
        $line = @($cart.groups.items | Where-Object { $_.itemId -eq $Product.id })
        if ($line.Count -eq 0) {
            $line = @(Invoke-DemoApi '/cart/items' $bob POST @{itemId = $Product.id})
        }
        $submitted = Invoke-DemoApi '/orders' $bob POST @{
            cartItemIds = @($line[0].id)
            tradeZoneId = $Product.tradeZoneId
            note = 'Classroom presentation'
        }
        if (@($submitted.orders).Count -ne 1 -or !$submitted.orders[0].id) { throw 'Expected one submitted order' }
        $order = Invoke-DemoApi "/orders/$($submitted.orders[0].id)" $bob
    }
    $url = "/orders/$($order.id)"
    if ($order.buyer.id -ne $bobAccount.Id -or $order.seller.id -ne $aliceAccount.Id -or
        @($order.items).Count -ne 1 -or $order.items[0].itemId -ne $Product.id -or
        [decimal]$order.estimatedTotal -ne [decimal]$Product.estimatedPrice -or
        [decimal]$order.items[0].priceSnapshot -ne [decimal]$Product.estimatedPrice) {
        throw "Unexpected order participants, item, or amount at $url"
    }
    if ($order.status -eq 'PENDING_PAYMENT') {
        $null = Invoke-DemoApi "$url/mock-pay" $bob POST @{confirm = $true}
        $order = Invoke-DemoApi $url $bob
    }
    if ($order.status -eq 'PAID' -and !$order.pickupPoint) {
        $points = Invoke-DemoApi "/trade-zones/$($Product.tradeZoneId)/pickup-points" $bob
        $point = @($points | Select-Object -First 1)[0]
        if (!$point.id) { throw 'No eligible pickup point returned' }
        $order = Invoke-DemoApi "$url/pickup-point" $bob PUT @{pickupPointId = $point.id}
    }
    if ($Deliver -and $order.status -eq 'PAID') {
        $order = Invoke-DemoApi "$url/deliver" $alice POST
    }
    $buyerView = Invoke-DemoApi $url $bob
    $sellerView = Invoke-DemoApi $url $alice
    if ($buyerView.role -ne 'BUYER' -or $sellerView.role -ne 'SELLER' -or
        $buyerView.status -notin 'PAID','DELIVERED','COMPLETED' -or
        ($Deliver -and $buyerView.status -notin 'DELIVERED','COMPLETED')) {
        throw "Unexpected order role or status at $url"
    }
    Write-Host "Order $($buyerView.id) item $($Product.id) $($buyerView.status) CNY $($buyerView.estimatedTotal)"
}

$aliceAccount = Connect-DemoAccount 'alice'
$bobAccount = Connect-DemoAccount 'bob'
$alice = $aliceAccount.Token
$bob = $bobAccount.Token
$admin = (Connect-DemoAccount 'admin').Token
$null = Invoke-DemoApi '/admin/users?page=0&size=20' $admin
$null = Invoke-DemoApi '/admin/reports?page=0&size=20' $admin

$calculator = Get-PresentationItem $alice '09-scientific-calculator'
$stand = Get-PresentationItem $alice '10-laptop-stand'
$game = Get-PresentationItem $alice '11-card-game'
$thermos = Get-PresentationItem $bob '12-thermos'
$waterBottle = (Invoke-DemoApi '/items/mine?page=0&size=100' $bob).items |
    Where-Object { $_.id -eq 6 -and $_.coverImageUrl -eq '/static/uploads/demo/6-1.png' }
if ($waterBottle.status -eq 'IN_SALE') {
    $null = Invoke-DemoApi '/items/6/off-shelf' $bob POST
}

Initialize-Order $calculator $false
Initialize-Order $stand $true
$null = Invoke-DemoApi '/orders?page=0&size=100&role=SELLER' $alice

$proposals = (Invoke-DemoApi '/swap-proposals?page=0&size=100' $alice).items
$matching = @(
    foreach ($summary in $proposals) {
        $proposal = Invoke-DemoApi "/swap-proposals/$($summary.id)" $alice
        if ($proposal.offerBundle.items.itemId -contains $game.id -and
            $proposal.wantItems.itemId -contains $thermos.id -and
            $proposal.status -in 'PENDING','ACCEPTED','COMPLETED') { $proposal }
    }
)
if ($matching.Count -gt 1) { throw 'Multiple matching presentation proposals' }
if ($matching.Count -eq 1) {
    $proposal = $matching[0]
} else {
    $bundles = (Invoke-DemoApi '/swap-bundles?page=0&size=100' $alice).items
    $matchingBundles = @(
        foreach ($overview in $bundles | Where-Object { $_.status -eq 'PACKED' }) {
            $candidate = Invoke-DemoApi "/swap-bundles/$($overview.id)" $alice
            if (@($candidate.items).Count -eq 1 -and $candidate.items[0].itemId -eq $game.id) { $candidate }
        }
    )
    if ($matchingBundles.Count -gt 1) { throw 'Multiple packed bundles for the board game' }
    $bundle = if ($matchingBundles.Count -eq 1) {
        $matchingBundles[0]
    } else {
        Invoke-DemoApi '/swap-bundles' $alice POST @{itemIds = @($game.id); title = 'Classroom board game'; tradeZoneId = $game.tradeZoneId}
    }
    $proposal = Invoke-DemoApi '/swap-proposals' $alice POST @{
        proposerBundleId = $bundle.id; targetItemIds = @($thermos.id)
        tradeZoneId = $game.tradeZoneId; message = 'Classroom board game for thermos'
    }
}
$url = "/swap-proposals/$($proposal.id)"
$from = Invoke-DemoApi $url $alice
$to = Invoke-DemoApi $url $bob
if ($from.role -ne 'PROPOSER' -or $to.role -ne 'TARGET' -or $from.offerBundle.items.itemId -notcontains $game.id -or
    $to.wantItems.itemId -notcontains $thermos.id) { throw 'Unexpected exchange participants or items' }
if ($from.status -eq 'PENDING' -and !$to.canAccept) { throw 'The pending proposal is past its acceptance window' }
Write-Host "Proposal $($from.id) $($from.status) Alice $($game.id) / Bob $($thermos.id)"

if ($RehearseSwap -and $from.status -ne 'COMPLETED') {
    if ($from.status -eq 'PENDING') { $null = Invoke-DemoApi "$url/accept" $bob POST }
    $code = Invoke-DemoApi "$url/swap-code" $alice
    if ($code.status -eq 'ISSUED') {
        $null = Invoke-DemoApi "$url/swap-code/verify" $bob POST @{code = $code.code}
    }
    $null = Invoke-DemoApi "$url/confirm" $alice POST @{confirm = $true}
    $completed = Invoke-DemoApi "$url/confirm" $bob POST @{confirm = $true}
    if ($completed.status -ne 'COMPLETED') { throw 'Both confirmations did not complete the proposal' }
    Write-Host "Proposal $($completed.id) COMPLETED"
}
$market = Invoke-DemoApi '/items?page=0&size=30' $null
Write-Host "Public marketplace total: $($market.total)"
Write-Host 'Demo trade initialization complete'
