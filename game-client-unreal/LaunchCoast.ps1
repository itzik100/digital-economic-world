param([string]$UE = 'C:\Program Files\Epic Games\UE_5.4',[switch]$BuildOnly)
$ErrorActionPreference='Stop'
$project=Join-Path $PSScriptRoot 'MyProject.uproject'
$build=Join-Path $UE 'Engine\Build\BatchFiles\Build.bat'
$editor=Join-Path $UE 'Engine\Binaries\Win64\UnrealEditor.exe'
foreach($file in @($project,$build,$editor,(Join-Path $PSScriptRoot 'Content\ThirdPerson\Blueprints\BP_ThirdPersonCharacter.uasset'))){
    if(!(Test-Path -LiteralPath $file)){throw "Missing $file"}
}
& $build MyProjectEditor Win64 Development "-Project=$project" -WaitMutex -NoHotReloadFromIDE
if($LASTEXITCODE -ne 0){throw "Unreal build failed with code $LASTEXITCODE"}
if(!$BuildOnly){
    & $editor $project '/Engine/Maps/Entry?game=/Script/MyProject.CoastMode' -game -windowed -ResX=1600 -ResY=900 -log
}
