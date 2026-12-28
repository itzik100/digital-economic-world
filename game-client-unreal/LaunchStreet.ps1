[CmdletBinding()]
param(
    [string]$UE = 'C:\Program Files\Epic Games\UE_5.4',
    [switch]$BuildOnly
)
$ErrorActionPreference = 'Stop'
$project = Join-Path $PSScriptRoot 'MyProject.uproject'
$build = Join-Path $UE 'Engine\Build\BatchFiles\Build.bat'
$editor = Join-Path $UE 'Engine\Binaries\Win64\UnrealEditor.exe'
foreach ($file in @($project, $build, $editor)) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing $file" }
}
$version = Get-Content -Raw (Join-Path $UE 'Engine\Build\Build.version') | ConvertFrom-Json
if ($version.MajorVersion -ne 5 -or $version.MinorVersion -ne 4) { throw 'Expected UE 5.4' }
$plugins = @(Get-ChildItem (Join-Path $UE 'Engine\Plugins\Marketplace') -Filter CesiumForUnreal.uplugin -Recurse -ErrorAction SilentlyContinue)
if ($plugins.Count -ne 1) { throw 'Install one CesiumForUnreal in Engine\Plugins\Marketplace' }
$plugin = Get-Content -Raw $plugins[0].FullName | ConvertFrom-Json
if ($plugin.VersionName -ne '2.12.0') { throw 'Expected Cesium for Unreal 2.12.0' }
& $build MyProjectEditor Win64 Development "-Project=$project" -WaitMutex '-MaxParallelActions=2'
if ($LASTEXITCODE -ne 0) { throw "Build failed ($LASTEXITCODE)" }
if ($BuildOnly) { return }
$keyFile = Join-Path $PSScriptRoot 'Saved\Private\GoogleTiles.key'
if (!(Test-Path -LiteralPath $keyFile -PathType Leaf)) { throw 'Missing local GoogleTiles.key' }
if (([string](Get-Content -Raw -LiteralPath $keyFile)) -notmatch '\A[A-Za-z0-9_-]+\s*\z') { throw 'Invalid local key format' }
& $editor $project '/Engine/Maps/Entry?game=/Script/MyProject.GenesisStreet' -game -windowed '-ResX=1920' '-ResY=1080' -log -NoLiveCoding
