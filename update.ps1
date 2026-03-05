# PortOS Update Script for Windows
# Run: powershell -ExecutionPolicy Bypass -File update.ps1

$ErrorActionPreference = "Stop"

Write-Host "==================================="
Write-Host "  PortOS Update"
Write-Host "==================================="
Write-Host ""

# Pull latest
Write-Host "Pulling latest changes..."
git pull --rebase --autostash
Write-Host ""

# Update dependencies
Write-Host "Updating dependencies..."
npm install
Push-Location client
npm install
Pop-Location
Push-Location server
npm install
Pop-Location
Write-Host ""

# Run setup (data dirs + browser deps)
Write-Host "Ensuring data & browser setup..."
npm run setup
Write-Host ""

# Ghostty sync (if installed)
node scripts/setup-ghostty.js
Write-Host ""

Write-Host "==================================="
Write-Host "  Update Complete!"
Write-Host "==================================="
Write-Host ""
Write-Host "Restart PortOS:"
Write-Host "  Development:  npm run dev"
Write-Host "  Production:   npm run pm2:restart"
Write-Host ""
