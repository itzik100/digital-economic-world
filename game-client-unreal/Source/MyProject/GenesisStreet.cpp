#include "GenesisStreet.h"
#include "Camera/CameraComponent.h"
#include "Cesium3DTileset.h"
#include "CesiumCameraManager.h"
#include "CesiumGeoreference.h"
#include "Engine/DirectionalLight.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "HAL/FileManager.h"
#include "InputCoreTypes.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Modules/ModuleManager.h"
#include "UnrealClient.h"

IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl, MyProject, "MyProject");

AGenesisViewPawn::AGenesisViewPawn()
{
    auto* Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("StreetCamera"));
    SetRootComponent(Camera);
    Camera->FieldOfView = 75.f;
    Camera->bConstrainAspectRatio = false;
    bUseControllerRotationYaw = false;
    AutoPossessPlayer = EAutoReceiveInput::Disabled;
}

AGenesisStreet::AGenesisStreet()
{
    PrimaryActorTick.bCanEverTick = true;
    DefaultPawnClass = nullptr;
}

void AGenesisStreet::StartPlay()
{
    Super::StartPlay();
    UWorld* World = GetWorld();
    APlayerController* PC = World->GetFirstPlayerController();
    FString Key;
    const FString KeyPath = FPaths::ProjectSavedDir() / TEXT("Private/GoogleTiles.key");
    if (!PC || !FFileHelper::LoadFileToString(Key, *KeyPath))
    {
        UE_LOG(LogTemp, Error, TEXT("Genesis: local player or Saved/Private/GoogleTiles.key missing"));
        return;
    }
    Key.TrimStartAndEndInline();
    bool bValid = !Key.IsEmpty();
    for (TCHAR Ch : Key)
    {
        bValid &= (FChar::IsAlnum(Ch) || Ch == TEXT('-') || Ch == TEXT('_'));
    }
    if (!bValid)
    {
        UE_LOG(LogTemp, Error, TEXT("Genesis: expected one URL-safe key"));
        return;
    }
    auto* Geo = ACesiumGeoreference::GetDefaultGeoreference(World);
    auto* Manager = ACesiumCameraManager::GetDefaultCameraManager(World);
    if (!Geo || !Manager) return;
    // Midtown Manhattan. WGS84 ellipsoid estimate, refined with a surface trace.
    Geo->SetOriginLongitudeLatitudeHeight(FVector(-73.9838, 40.7540, -15.0));
    View = World->SpawnActor<AGenesisViewPawn>(FVector(0,-8000,3000), FRotator(-80,29,0));
    if (!View) return;
    PC->Possess(View.Get());
    PC->SetViewTarget(View.Get());
    World->SpawnActor<ADirectionalLight>(FVector::ZeroVector, FRotator(-45,35,0));
    World->SpawnActor<ASkyAtmosphere>();
    // Square 90-degree selection camera at 250 m covers 500 m at local Z=0.
    Manager->AddCamera(FCesiumCamera(FVector2D(1024,1024), FVector(0,0,25000), FRotator(-90,0,0), 90.0));
    Tiles = World->SpawnActorDeferred<ACesium3DTileset>(ACesium3DTileset::StaticClass(), FTransform::Identity);
    if (!Tiles) return;
    Tiles->SetGeoreference(TSoftObjectPtr<ACesiumGeoreference>(Geo));
    Tiles->SetTilesetSource(ETilesetSource::FromUrl);
    Tiles->SetCreatePhysicsMeshes(true);
    Tiles->SetIgnoreKhrMaterialsUnlit(false);
    Tiles->ShowCreditsOnScreen = true;
    Tiles->SetUrl(FString(TEXT("https://tile.googleapis.com/v1/3dtiles/root.json?key=")) + Key);
    Tiles->FinishSpawning(FTransform::Identity);
    UE_LOG(LogTemp, Display, TEXT("Genesis: waiting for tiles and ground"));
}

void AGenesisStreet::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    if (!IsValid(Tiles.Get()) || !IsValid(View.Get())) return;
    APlayerController* PC = GetWorld()->GetFirstPlayerController();
    if (!PC) return;
    FHitResult Hit;
    FCollisionQueryParams Query(SCENE_QUERY_STAT(GenesisGround), true, View.Get());
    const bool bGround = GetWorld()->LineTraceSingleByChannel(
        Hit, FVector(0,-8000,2500), FVector(0,-8000,-2500), ECC_Visibility, Query)
        && Hit.GetActor() == Tiles.Get() && Hit.ImpactNormal.Z > 0.85;
    if (!bGround || Tiles->GetLoadProgress() < 99.9f)
    {
        StableSeconds = 0;
        bReady = false;
        return;
    }
    const double Z = Hit.ImpactPoint.Z;
    if (FMath::Abs(LastZ - Z) > 5.0)
    {
        StableSeconds = 0;
        bReady = false;
    }
    LastZ = Z;
    StableSeconds += DeltaSeconds;
    if (StableSeconds < 2.f) return;
    const FVector Eye(0,-8000,Z + 240.0);
    if (!View->GetActorLocation().Equals(Eye, 5.0))
    {
        View->SetActorLocationAndRotation(Eye, FRotator(-5,29,0));
        StableSeconds = 0;
        bReady = false;
        return;
    }
    if (!bReady)
    {
        UE_LOG(LogTemp, Display, TEXT("Genesis: ready for visual inspection. Press K to capture with credits."));
        bReady = true;
    }
    if (PC->WasInputKeyJustPressed(EKeys::K) && !FScreenshotRequest::IsScreenshotRequested())
    {
        const FString Dir = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("Genesis"));
        IFileManager::Get().MakeDirectory(*Dir, true);
        FScreenshotRequest::RequestScreenshot(Dir / TEXT("Street500.png"), true, false);
        UE_LOG(LogTemp, Display, TEXT("Genesis: screenshot requested, verify Saved/Genesis/Street500.png"));
    }
}
