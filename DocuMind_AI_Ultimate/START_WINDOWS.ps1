$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "backend")
if (-not (Test-Path ".venv\Scripts\python.exe")) { throw "Run SETUP_WINDOWS.ps1 first (see README.md)." }
& ".\.venv\Scripts\python.exe" -m uvicorn serve:app --host 127.0.0.1 --port 8000
