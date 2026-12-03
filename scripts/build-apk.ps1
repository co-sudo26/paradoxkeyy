# PowerShell helper script to build Android APK locally
$ErrorActionPreference = "Stop"

Write-Host "=========================================" -ForegroundColor Cyan
Write-Host "  Antigravity Vault: Android APK Builder " -ForegroundColor Cyan
Write-Host "=========================================" -ForegroundColor Cyan

# 1. Check for Java
$javaCmd = Get-Command java -ErrorAction SilentlyContinue
if (-not $javaCmd) {
    Write-Warning "Java JDK 17+ is required to build an APK locally."
    Write-Host "You can install it with: winget install Microsoft.OpenJDK.17" -ForegroundColor Yellow
    Write-Host "Alternatively, open the project in Android Studio: npx cap open android" -ForegroundColor Yellow
    exit 1
}

# 2. Build Web Bundle
Write-Host "[1/3] Building production web assets..." -ForegroundColor Green
$nodeDir = 'C:\Users\Sharushan\AppData\Local\Microsoft\WinGet\Packages\OpenJS.NodeJS.LTS_Microsoft.Winget.Source_8wekyb3d8bbwe\node-v24.20.0-win-x64'
if (Test-Path $nodeDir) { $env:Path = "$nodeDir;$env:Path" }
npm run build

# 3. Sync to Android
Write-Host "[2/3] Syncing assets to native Android project..." -ForegroundColor Green
npx cap sync android

# 4. Compile APK with Gradle
Write-Host "[3/3] Compiling APK using Gradle..." -ForegroundColor Green
Set-Location "android"
.\gradlew.bat assembleDebug

if (Test-Path "app\build\outputs\apk\debug\app-debug.apk") {
    $apkPath = Resolve-Path "app\build\outputs\apk\debug\app-debug.apk"
    Write-Host "`nSUCCESS! APK generated at:" -ForegroundColor Cyan
    Write-Host $apkPath -ForegroundColor White
} else {
    Write-Error "APK compilation completed but output file was not found."
}
