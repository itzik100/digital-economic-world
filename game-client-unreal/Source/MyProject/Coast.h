#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "CoastModel.h"
#include "Coast.generated.h"

UCLASS()
class ACoastMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    ACoastMode();
    virtual void InitGame(const FString& MapName,const FString& Options,FString& ErrorMessage) override;
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    virtual AActor* ChoosePlayerStart_Implementation(AController* Player) override;
    Coast::Drive State;
    bool Driving=false;
    bool Close=false;
private:
    UPROPERTY() TObjectPtr<AActor> StartPoint;
    UPROPERTY() TObjectPtr<AActor> Truck;
    UPROPERTY() TObjectPtr<AActor> CameraRig;
    UPROPERTY() TArray<TObjectPtr<AActor>> Traffic;
    UPROPERTY() TArray<TObjectPtr<USceneComponent>> Wheels;
    float Elapsed=0;
    bool WasPressed=false;
    void BuildStreet();
    AActor* MakePickup(bool PlayerVehicle);
};
UCLASS()
class ACoastHUD : public AHUD
{
    GENERATED_BODY()
public:
    virtual void DrawHUD() override;
};
