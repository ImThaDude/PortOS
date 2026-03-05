# PortOS Setup Script for Windows
# Run: powershell -ExecutionPolicy Bypass -File setup.ps1

$ErrorActionPreference = "Stop"

Write-Host "==================================="
Write-Host "  PortOS Setup"
Write-Host "==================================="
Write-Host ""

# Check for Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "Node.js is required but not installed."
    Write-Host "Install it from: https://nodejs.org/"
    exit 1
}

$nodeVersion = (node -v) -replace '^v(\d+)\..*', '$1'
if ([int]$nodeVersion -lt 18) {
    Write-Host "Node.js 18+ required (found v$nodeVersion)"
    exit 1
}

Write-Host "Installing dependencies..."
npm install
Push-Location client
npm install
Pop-Location
Push-Location server
npm install
Pop-Location

Write-Host ""
Write-Host "Setting up data directory..."
npm run setup

Write-Host ""

# Optional Ghostty setup
$setupGhostty = Read-Host "Set up Ghostty terminal themes? (y/N)"
if ($setupGhostty -match '^[Yy]$') {
    node scripts/setup-ghostty.js
}

Write-Host ""
Write-Host "==================================="
Write-Host "  Setup Complete!"
Write-Host "==================================="
Write-Host ""
Write-Host "Start PortOS:"
Write-Host "  Development:  npm run dev"
Write-Host "  Production:   npm run pm2:start"
Write-Host "  Stop:         npm run pm2:stop"
Write-Host "  Logs:         npm run pm2:logs"
Write-Host ""
Write-Host "Access at: http://localhost:5555"
Write-Host ""
