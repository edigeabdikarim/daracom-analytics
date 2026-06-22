# AmoCRM data collector -> data.json for "Magazin" funnel dashboard (Bugatti)
# Fetches raw data only (leads + stage-change events), normalizes fields.
# All analytics live in JS inside dashboard.html (portable to GAS later).

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$lines = Get-Content (Join-Path $root "secrets.env")
$tok = ($lines | Where-Object { $_ -match '^AMO_TOKEN=' }) -replace '^AMO_TOKEN=',''
$base = "https://bugattikz.amocrm.ru/api/v4"
$PIPELINE = 10384290

# Lead custom fields
$F_CLOSE  = 1155673   # close reason
$F_REAL   = 1185241   # realization reason (50/50 vs 100/0)
$F_SOURCE = 1148605   # source
$F_WAIT   = 1185239   # wait reason

$wc = New-Object System.Net.WebClient
$wc.Headers.Add("Authorization","Bearer $tok")
function GetJson($url) {
  $bytes = $wc.DownloadData($url)
  if ($bytes.Length -eq 0) { return $null }
  return [System.Text.Encoding]::UTF8.GetString($bytes) | ConvertFrom-Json
}
function CfVal($lead, $fid) {
  if (-not $lead.custom_fields_values) { return $null }
  $f = $lead.custom_fields_values | Where-Object { $_.field_id -eq $fid }
  if ($f -and $f.values) { return $f.values[0].value }
  return $null
}

# --- 1. Leads ---
Write-Host "Fetching leads..."
$leads = @()
$page = 1
do {
  $url = "$base/leads?limit=250&page=$page"
  $j = GetJson $url
  if (-not $j -or -not $j._embedded.leads) { break }
  foreach ($l in $j._embedded.leads) {
    if ($l.pipeline_id -ne $PIPELINE) { continue }
    $tags = @()
    if ($l._embedded -and $l._embedded.tags) { $tags = @($l._embedded.tags | ForEach-Object { $_.name }) }
    $leads += [ordered]@{
      id      = $l.id
      created = $l.created_at
      status  = $l.status_id
      price   = $l.price
      tags    = $tags
      closeR  = CfVal $l $F_CLOSE
      realR   = CfVal $l $F_REAL
      source  = CfVal $l $F_SOURCE
      waitR   = CfVal $l $F_WAIT
    }
  }
  $page++
} while ($j._embedded.leads.Count -eq 250 -and $page -le 60)
Write-Host ("  leads: " + $leads.Count)

# --- 2. Stage-change events (full history, no date cutoff) ---
Write-Host "Fetching stage-change events..."
$from = [DateTimeOffset]::new(2025,1,1,0,0,0,[TimeSpan]::FromHours(5)).ToUnixTimeSeconds()
$events = @()
$page = 1
do {
  $url = "$base/events?filter[type]=lead_status_changed&filter[created_at][from]=$from&limit=250&page=$page"
  $j = GetJson $url
  if (-not $j -or -not $j._embedded.events) { break }
  foreach ($e in $j._embedded.events) {
    $to = $null; $fr = $null
    if ($e.value_after  -and $e.value_after[0].lead_status)  { $to = $e.value_after[0].lead_status.id }
    if ($e.value_before -and $e.value_before[0].lead_status) { $fr = $e.value_before[0].lead_status.id }
    $events += [ordered]@{ lead = $e.entity_id; at = $e.created_at; from = $fr; to = $to; by = $e.created_by }
  }
  $page++
} while ($j._embedded.events.Count -eq 250 -and $page -le 400)
Write-Host ("  events: " + $events.Count)

# --- 3. Write data.json ---
$out = [ordered]@{
  generated = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
  pipeline  = $PIPELINE
  leads     = $leads
  events    = $events
}
$json = $out | ConvertTo-Json -Depth 6 -Compress
[System.IO.File]::WriteAllText((Join-Path $root "data.json"), $json, (New-Object System.Text.UTF8Encoding($false)))
$kb = [math]::Round((Get-Item (Join-Path $root 'data.json')).Length/1KB)
Write-Host ("Done: data.json " + $kb + " KB")
