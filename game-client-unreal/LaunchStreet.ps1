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
$checks = @((Join-Path $PSScriptRoot 'StreetPreflight.py'), '--ue', $UE)
if ($BuildOnly) { $checks += '--build-only' }
& python @checks
if ($LASTEXITCODE -ne 0) { throw 'Street preflight failed before build' }
& $build MyProjectEditor Win64 Development "-Project=$project" -WaitMutex '-MaxParallelActions=2'
if ($LASTEXITCODE -ne 0) { throw "Build failed ($LASTEXITCODE)" }
if ($BuildOnly) { return }
& $editor $project '/Engine/Maps/Entry?game=/Script/MyProject.GenesisStreet' -game -windowed '-ResX=1920' '-ResY=1080' -log -NoLiveCoding
