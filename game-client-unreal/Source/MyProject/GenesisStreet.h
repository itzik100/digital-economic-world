#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/Pawn.h"
#include "GenesisStreet.generated.h"

class ACesium3DTileset;

UCLASS()
class MYPROJECT_API AGenesisViewPawn : public APawn
{
    GENERATED_BODY()
public:
    AGenesisViewPawn();
};

UCLASS()
class MYPROJECT_API AGenesisStreet : public AGameModeBase
{
    GENERATED_BODY()
public:
    AGenesisStreet();
    virtual void StartPlay() override;
    virtual void Tick(float DeltaSeconds) override;
private:
    UPROPERTY(Transient)
    TObjectPtr<ACesium3DTileset> Tiles;
    UPROPERTY(Transient)
    TObjectPtr<AGenesisViewPawn> View;
    double LastZ = 0;
    float StableSeconds = 0;
    FString PendingDir;
    FString PendingJson;
    FString LocalKeyPath;
    void FinishEvidence();
    bool bReady = false;
};
