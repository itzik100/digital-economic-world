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
#include "Camera/PlayerCameraManager.h"
#include "Interfaces/IPluginManager.h"
#include "Misc/EngineVersion.h"
#include "Misc/Crc.h"
#include "Serialization/JsonSerializer.h"
#include "Dom/JsonObject.h"

namespace
{
const TCHAR* const GoogleRoot = TEXT("https://tile.googleapis.com/v1/3dtiles/root.json");
}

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
    LocalKeyPath = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("Private/GoogleTiles.key"));
    if (!PC || !FFileHelper::LoadFileToString(Key, *LocalKeyPath))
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
    Tiles->SetUrl(FString(GoogleRoot) + TEXT("?key=") + Key);
    Tiles->FinishSpawning(FTransform::Identity);
    UE_LOG(LogTemp, Display, TEXT("Genesis: waiting for tiles and ground"));
}

void AGenesisStreet::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    if (!PendingDir.IsEmpty() && !FScreenshotRequest::IsScreenshotRequested())
    {
        FinishEvidence();
        PendingDir.Reset();
        PendingJson.Reset();
    }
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
        auto Plugin = IPluginManager::Get().FindPlugin(TEXT("CesiumForUnreal"));
        auto* Geo = ACesiumGeoreference::GetDefaultGeoreference(this);
        if (!Plugin.IsValid() || !Geo || !PC->PlayerCameraManager || PC->GetViewTarget() != View.Get())
        {
            UE_LOG(LogTemp, Error, TEXT("Genesis: capture context invalid"));
            return;
        }
        const FVector CameraPos = PC->PlayerCameraManager->GetCameraLocation();
        if (!CameraPos.Equals(Eye, 6.0)) return;
        const FVector LLH = Geo->TransformUnrealPositionToLongitudeLatitudeHeight(CameraPos);
        const FDateTime Now = FDateTime::UtcNow();
        const FString Id = Now.ToString(TEXT("%Y%m%dT%H%M%SZ-")) + FGuid::NewGuid().ToString();
        const FString Dir = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("Genesis") / Id);
        if (!IFileManager::Get().MakeDirectory(*Dir, true))
        {
            UE_LOG(LogTemp, Error, TEXT("Genesis: cannot create capture folder"));
            return;
        }
        TSharedRef<FJsonObject> Data = MakeShared<FJsonObject>();
        Data->SetStringField(TEXT("capture_id"), Id);
        Data->SetStringField(TEXT("requested_utc"), Now.ToIso8601());
        Data->SetStringField(TEXT("unreal_version"), FEngineVersion::Current().ToString());
        Data->SetStringField(TEXT("cesium_version"), Plugin->GetDescriptor().VersionName);
        Data->SetNumberField(TEXT("latitude_deg"), LLH.Y);
        Data->SetNumberField(TEXT("longitude_deg"), LLH.X);
        Data->SetNumberField(TEXT("camera_ellipsoid_m"), LLH.Z);
        Data->SetNumberField(TEXT("height_above_hit_m"), (CameraPos.Z - Hit.ImpactPoint.Z) / 100.0);
        Data->SetStringField(TEXT("map_source"), GoogleRoot);
        Data->SetStringField(TEXT("key_path"), LocalKeyPath);
        Data->SetBoolField(TEXT("credits_requested"), Tiles->ShowCreditsOnScreen);
        Data->SetField(TEXT("credits_visible"), MakeShared<FJsonValueNull>());
        Data->SetStringField(TEXT("credits_review"), TEXT("pending"));
        PendingJson.Reset();
        auto Writer = TJsonWriterFactory<>::Create(&PendingJson);
        if (!FJsonSerializer::Serialize(Data, Writer)) return;
        PendingDir = Dir;
        FScreenshotRequest::RequestScreenshot(Dir / TEXT("Street500.png"), true, false);
    }
}

void AGenesisStreet::FinishEvidence()
{
    TArray<uint8> Bytes;
    const uint8 Signature[] = {137,80,78,71,13,10,26,10};
    const uint8 End[] = {0,0,0,0,73,69,78,68,174,66,96,130};
    if (!FFileHelper::LoadFileToArray(Bytes, *(PendingDir / TEXT("Street500.png"))) ||
        Bytes.Num() < 45 || FMemory::Memcmp(Bytes.GetData(), Signature, sizeof(Signature)) ||
        FMemory::Memcmp(Bytes.GetData()+Bytes.Num()-sizeof(End), End, sizeof(End)))
    {
        UE_LOG(LogTemp, Error, TEXT("Genesis: missing or incomplete SDR PNG. No evidence written."));
        return;
    }
    TSharedPtr<FJsonObject> Data;
    auto Reader = TJsonReaderFactory<>::Create(PendingJson);
    if (!FJsonSerializer::Deserialize(Reader, Data) || !Data.IsValid()) return;
    Data->SetStringField(TEXT("saved_utc"), FDateTime::UtcNow().ToIso8601());
    Data->SetStringField(TEXT("png_crc32"), FString::Printf(TEXT("%08x"), FCrc::MemCrc32(Bytes.GetData(), Bytes.Num())));
    FString Output;
    auto Writer = TJsonWriterFactory<>::Create(&Output);
    const FString Tmp = PendingDir / TEXT("Street500.json.tmp");
    const FString Final = PendingDir / TEXT("Street500.json");
    if (!FJsonSerializer::Serialize(Data, Writer) ||
        !FFileHelper::SaveStringToFile(Output, *Tmp, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM) ||
        !IFileManager::Get().Move(*Final, *Tmp))
    {
        UE_LOG(LogTemp, Error, TEXT("Genesis: JSON write failed. Reject this capture."));
        return;
    }
    UE_LOG(LogTemp, Display, TEXT("Genesis: evidence saved %s. Review credits in the PNG."), *Final);
}
