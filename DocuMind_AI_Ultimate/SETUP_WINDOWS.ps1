param([switch]$CoreOnly)
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "backend")
function Run-Checked {
    param([string]$Command, [string[]]$Arguments)
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Command failed (exit $LASTEXITCODE). See README.md." }
}
if (-not (Test-Path ".venv\Scripts\python.exe")) {
    Run-Checked "py" @("-3.11","-m","venv",".venv")
}
$python = (Resolve-Path ".venv\Scripts\python.exe").Path
Run-Checked $python @("-m","pip","install","-r","requirements.txt")
if (-not $CoreOnly) {
    Run-Checked $python @("-m","pip","install","torch","--index-url","https://download.pytorch.org/whl/cpu")
    Run-Checked $python @("-m","pip","install","-r","requirements-ultimate.txt")
}
if (-not (Test-Path ".env")) { Copy-Item ".env.example" ".env" }
Write-Host "Setup complete. Ensure Ollama is running and models are installed, then run START_WINDOWS.bat."
