# Run after installing Ollama and Python 3.12. Use existing local Ollama (no cloud model).
param(
 [Parameter(Mandatory=$true)][string]$Dataset,
 [Parameter(Mandatory=$true)][string]$Checkpoint,
 [Parameter(Mandatory=$true)][string]$Output,
 [switch]$FullCampaign,
 [string]$ModelA="qwen3:4b",
 [string]$ModelB="granite3.3:8b",
 [ValidateRange(1,8)][int]$BatchSize=1
)
$ErrorActionPreference = "Stop"
$env:OLLAMA_HOST = "127.0.0.1:11434"
$env:OLLAMA_NO_CLOUD = "1"
$env:OLLAMA_MAX_LOADED_MODELS = "1"
$env:OLLAMA_NUM_PARALLEL = "1"
# Dedicated service: stop any conflicting Ollama service manually before executing.
if (Test-NetConnection 127.0.0.1 -Port 11434 -InformationLevel Quiet) {
 throw "Port 11434 already in use. Stop the other Ollama service before this isolated campaign."
}
$server = Start-Process -FilePath "ollama" -ArgumentList "serve" -PassThru -WindowStyle Hidden -RedirectStandardOutput "$Checkpoint.server.log" -RedirectStandardError "$Checkpoint.server.err.log"
try {
 Start-Sleep -Seconds 5
 ollama pull $ModelA
 if ($LASTEXITCODE -ne 0) {throw "Qwen pull failed"}
 ollama pull $ModelB
 if ($LASTEXITCODE -ne 0) {throw "Granite pull failed"}
 $splits = if ($FullCampaign) { @("train","validation","holdout") } else { @("train") }
 $limit = if ($FullCampaign) {0} else {9}
 foreach ($split in $splits) {
  python "$PSScriptRoot/ollama_anchor_campaign.py" run --dataset $Dataset --checkpoint $Checkpoint --models $ModelA $ModelB --split $split --limit $limit --batch $BatchSize
  if ($LASTEXITCODE -ne 0) {throw "Campaign failed; resume same checkpoint after diagnosing"}
 }
 python "$PSScriptRoot/ollama_anchor_campaign.py" export --dataset $Dataset --checkpoint $Checkpoint --out $Output
 if ($LASTEXITCODE -ne 0) {throw "Export failed"}
} finally {
 if (!$server.HasExited) { Stop-Process -Id $server.Id }
}
