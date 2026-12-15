#include "Coast.h"
#include "Modules/ModuleManager.h"
#include "Engine/World.h"
#include "Engine/Canvas.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/PlayerStart.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/TextRenderComponent.h"
#include "Components/PointLightComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "UObject/ConstructorHelpers.h"

IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl,MyProject,"MyProject");

namespace {
AActor* Root(UWorld* World) {
    AActor* A=World->SpawnActor<AActor>();
    auto* RootComp=NewObject<USceneComponent>(A);
    A->SetRootComponent(RootComp);
    RootComp->RegisterComponent();
    return A;
}
template<class C> C* Part(AActor* A,FVector P) {
    C* Item=NewObject<C>(A);
    Item->SetupAttachment(A->GetRootComponent());
    Item->SetRelativeLocation(P);
    return Item;
}
struct Kit {
    AActor* Owner;
    UStaticMesh* Cube=LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Cube.Cube"));
    UStaticMesh* Cylinder=LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
    TMap<uint32,UInstancedStaticMeshComponent*> Batches;
    explicit Kit(AActor* A):Owner(A){}
    void Paint(UStaticMeshComponent* C,uint32 RGB) {
        if(auto* Mat=C->CreateDynamicMaterialInstance(0)) {
            Mat->SetVectorParameterValue(TEXT("Color"),FLinearColor::FromSRGBColor(FColor(RGB>>16,RGB>>8,RGB)));
        }
    }
    void Box(uint32 RGB,FVector P,FVector Size,bool Solid=false) {
        auto*& Batch=Batches.FindOrAdd(RGB|(Solid?0x1000000u:0u));
        if(!Batch){
            Batch=Part<UInstancedStaticMeshComponent>(Owner,FVector::ZeroVector);
            Batch->SetStaticMesh(Cube);
            Batch->SetCollisionProfileName(Solid?TEXT("BlockAll"):TEXT("NoCollision"));
            Paint(Batch,RGB);
            Batch->RegisterComponent();
        }
        Batch->AddInstance(FTransform(FQuat::Identity,P,Size/100.));
    }
    void Label(FString Message,FVector P,float Height) {
        auto* Text=Part<UTextRenderComponent>(Owner,P);
        Text->SetRelativeRotation(FRotator(0,180,0));
        Text->SetHorizontalAlignment(EHTA_Center);
        Text->SetText(FText::FromString(Message));
        Text->SetWorldSize(Height);
        Text->RegisterComponent();
    }
};
constexpr uint32 Coal=0x222931, Ivory=0xf5e9cf, Ocean=0x16455a, Ember=0xea481c;
}
ACoastMode::ACoastMode() {
    PrimaryActorTick.bCanEverTick=true;
    HUDClass=ACoastHUD::StaticClass();
    static ConstructorHelpers::FClassFinder<ACharacter> Hero(TEXT("/Game/ThirdPerson/Blueprints/BP_ThirdPersonCharacter"));
    if(Hero.Succeeded()) DefaultPawnClass=Hero.Class;
}
void ACoastMode::InitGame(const FString& MapName,const FString& Options,FString& ErrorMessage) {
    Super::InitGame(MapName,Options,ErrorMessage);
    BuildStreet();
    StartPoint=GetWorld()->SpawnActor<APlayerStart>(FVector(920,95,115),FRotator::ZeroRotator);
}
AActor* ACoastMode::ChoosePlayerStart_Implementation(AController* Player) {
    return StartPoint?StartPoint.Get():Super::ChoosePlayerStart_Implementation(Player);
}
void ACoastMode::BuildStreet() {
    AActor* Place=Root(GetWorld());
    Kit K(Place);
    auto* Sky=Part<USkyAtmosphereComponent>(Place,FVector::ZeroVector);
    Sky->RegisterComponent();
    auto* Sun=Part<UDirectionalLightComponent>(Place,FVector(0,0,1000));
    Sun->SetRelativeRotation(FRotator(-24,42,0));
    Sun->bAtmosphereSunLight=true;
    Sun->SetLightColor(FLinearColor(1,.78,.57));
    Sun->SetIntensity(8);
    Sun->RegisterComponent();
    auto* Fill=Part<USkyLightComponent>(Place,FVector(0,0,2000));
    Fill->RegisterComponent();
    K.Box(0xb99a70,{25000,0,-85},{55000,16000,120},true);
    K.Box(0x244f61,{25000,-27000,-110},{95000,38000,50});
    K.Box(0x393d42,{25000,0,-12},{50000,1200,24},true);
    K.Box(0xb4afa0,{25000,-840,-5},{50000,475,32},true);
    K.Box(0xb4afa0,{19500,840,-5},{39000,475,32},true);
    K.Box(0xb4afa0,{43300,1360,-12},{8600,1520,24},true);
    for(int X=0;X<50000;X+=500){
        K.Box(0xf9bb48,{X+150.,0,1},{275,12,2});
        for(int S:{-1,1})if(S<0||X<39000||X>=47500)
            K.Box(Ivory,{X+250.,S*565.,1},{500,12,2});
        K.Box(Coal,{X+250.,-1030,57},{15,15,108},true);
        K.Box(0xa8aba9,{X+250.,-1030,103},{500,11,14},true);
        if(X%2500==0){
            K.Box(Coal,{X+100.,-660,310},{14,14,620},true);
            K.Box(Coal,{X+100.,-560,615},{15,225,13});
            K.Box(Ivory,{X+100.,-460,606},{50,96,9});
        }
    }
    FRandomStream R(184);
    for(int I=0;I<19;I++){
        double X=1000+I*2000., H=R.RandRange(2,5)*340.;
        K.Box(I%2?0xdbb992:0xe5dec4,{X,1850,H/2},{1790,1500,H},true);
        K.Box(Ivory,{X,1840,H+20},{1850,1560,40});
        for(double Z=190;Z<H;Z+=340){
            for(int J=-3;J<=3;J++){
                K.Box(Ocean,{X+J*225.,1094,Z},{160,14,207});
                K.Box(Coal,{X+J*225.,1085,Z},{5,6,207});
                K.Box(Ocean,{X-899,1850+J*193.,Z},{14,125,185});
            }
            K.Box(Ivory,{X,1020,Z+116},{1790,186,19});
        }
        K.Box(I%3?0x228279:Ember,{X,994,292},{1760,211,37});
    }
    K.Box(Ivory,{43700,1900,209},{2200,740,418},true);
    K.Box(Ocean,{43700,1525,179},{2060,12,292});
    K.Box(Ember,{43700,1900,430},{2250,780,48});
    K.Box(Ivory,{43700,1020,502},{1900,980,45});
    K.Box(Ember,{43700,1020,560},{1904,985,76});
    K.Label(TEXT("GENESIS   /   FUEL BAY"),{42742,1020,527},66);
    for(double X:{43300.,43700.,44100.}){
        K.Box(Coal,{X,1050,13},{285,122,26},true);
        K.Box(Ivory,{X+92,1050,250},{54,54,500},true);
        K.Box(Ember,{X,1050,105},{94,86,160},true);
        K.Box(Ivory,{X,1050,187},{104,96,90});
        K.Box(Coal,{X,1000,187},{85,7,52});
        K.Box(0x91f5ca,{X,995,196},{64,4,17});
        for(int S:{-1,1})K.Box(0xeeb321,{X+S*123.,1010,54},{16,16,108});
        auto* Light=Part<UPointLightComponent>(Place,FVector(X,820,455));
        Light->SetIntensity(2900); Light->SetAttenuationRadius(650);
        Light->SetCastShadows(false); Light->RegisterComponent();
    }
}
AActor* ACoastMode::MakePickup(bool PlayerVehicle) {
    AActor* Vehicle=Root(GetWorld());
    Kit K(Vehicle);
    uint32 Paint=PlayerVehicle?Ember:0x388391;
    K.Box(Coal,{0,0,55},{466,196,39},true);
    K.Box(Paint,{0,0,99},{451,201,59},true);
    K.Box(Ocean,{31,0,158},{195,181,67},true);
    K.Box(Paint,{31,0,193},{203,190,10});
    K.Box(Coal,{-145,0,129},{146,168,4});
    K.Box(Paint,{-220,0,135},{12,198,29});
    K.Box(0xbbc2c8,{-230,0,55},{12,209,16});
    K.Box(Ivory,{-229,0,83},{4,50,17});
    for(int S:{-1,1}){
        K.Box(Paint,{-145,S*93.,134},{149,13,29});
        K.Box(0xad160e,{-228,S*83.,111},{8,24,47});
        K.Box(Ivory,{227,S*72.,105},{8,50,25});
        for(double X:{-66.,38.,127.})K.Box(Paint,{X,S*91.,158},{8,7,70});
        for(double X:{-145.,145.}){
            auto* Tire=Part<UStaticMeshComponent>(Vehicle,FVector(X,S*96.,44));
            Tire->SetStaticMesh(K.Cylinder); Tire->SetCollisionEnabled(ECollisionEnabled::NoCollision);
            Tire->SetRelativeRotation(FRotator(0,0,90));Tire->SetRelativeScale3D(FVector(.88,.88,.33));
            K.Paint(Tire,0x17181b); Tire->RegisterComponent();
            if(PlayerVehicle)Wheels.Add(Tire);
            auto* Rim=Part<UStaticMeshComponent>(Vehicle,FVector(X,S*113.,44));
            Rim->SetStaticMesh(K.Cylinder);Rim->SetCollisionEnabled(ECollisionEnabled::NoCollision);
            Rim->SetRelativeRotation(FRotator(0,0,90));Rim->SetRelativeScale3D(FVector(.48,.48,.03));
            K.Paint(Rim,0xa0a8b2);Rim->RegisterComponent();
        }
    }
    return Vehicle;
}
void ACoastMode::BeginPlay(){
    Super::BeginPlay();
    Truck=MakePickup(true);
    Truck->SetActorLocation(FVector(State.x*100,State.y*100,0));
    auto* Rig=GetWorld()->SpawnActor<ACameraActor>();
    Rig->GetCameraComponent()->SetFieldOfView(78);
    CameraRig=Rig;
    for(int I=0;I<4;I++){
        auto* Van=MakePickup(false);
        Van->SetActorLocationAndRotation(FVector(9000+I*12000,-270,0),FRotator(0,180,0));
        Traffic.Add(Van);
    }
}
void ACoastMode::Tick(float DeltaSeconds){
    Super::Tick(DeltaSeconds);
    auto* PC=GetWorld()->GetFirstPlayerController();
    if(!PC || !PC->GetPawn() || !Truck || !CameraRig)return;
    auto* Hero=PC->GetPawn();
    auto* Character=Cast<ACharacter>(Hero);
    const bool Press=PC->IsInputKeyDown(EKeys::E);
    const bool Use=Press&&!WasPressed;
    WasPressed=Press;
    Close=FVector::Dist2D(Hero->GetActorLocation(),Truck->GetActorLocation())<410;
    if(Use && !Driving && Close){
        Driving=true;
        if(Character)Character->GetCharacterMovement()->DisableMovement();
        Hero->DisableInput(PC);
        Hero->SetActorHiddenInGame(true);
        Hero->SetActorEnableCollision(false);
        PC->SetViewTargetWithBlend(CameraRig.Get(),.42f);
    }else if(Use && Driving && State.ready()){
        State.pay();
    }else if(Use && Driving && std::abs(State.speed)<.12){
        FVector Exit=Truck->GetActorLocation()-Truck->GetActorRightVector()*185+FVector(0,0,110);
        if(GetWorld()->FindTeleportSpot(Hero,Exit,Truck->GetActorRotation())){
            Hero->SetActorLocation(Exit);
            Hero->SetActorHiddenInGame(false);
            Hero->SetActorEnableCollision(true);
            Hero->EnableInput(PC);
            if(Character)Character->GetCharacterMovement()->SetMovementMode(MOVE_Walking);
            PC->SetControlRotation(Truck->GetActorRotation());
            PC->SetViewTargetWithBlend(Hero,.35f);
            Driving=false;
        }
    }
    if(Driving){
        const double Throttle=int(PC->IsInputKeyDown(EKeys::W))-int(PC->IsInputKeyDown(EKeys::S));
        const double Turn=int(PC->IsInputKeyDown(EKeys::D))-int(PC->IsInputKeyDown(EKeys::A));
        const int Steps=FMath::Max(1,FMath::CeilToInt(DeltaSeconds*120));
        for(int I=0;I<Steps;I++)State.step(DeltaSeconds/Steps,Throttle,Turn,PC->IsInputKeyDown(EKeys::SpaceBar));
        Truck->SetActorLocationAndRotation(FVector(State.x*100,State.y*100,0),FRotator(0,FMath::RadiansToDegrees(State.angle),0));
        Hero->SetActorLocation(Truck->GetActorLocation()+FVector(0,0,100));
        for(auto& Tire:Wheels)Tire->AddLocalRotation(FRotator(0,-FMath::RadiansToDegrees(State.speed*DeltaSeconds/.44),0));
    }
    const FVector Behind=Truck->GetActorLocation()-Truck->GetActorForwardVector()*780+FVector(0,0,360);
    CameraRig->SetActorLocationAndRotation(Behind,Truck->GetActorRotation()+FRotator(-13,0,0));
    Elapsed+=DeltaSeconds;
    for(auto& Van:Traffic){
        FVector P=Van->GetActorLocation();
        const auto Blocked=[P](AActor* A){
            const FVector D=A->GetActorLocation()-P;
            return std::abs(D.Y)<215 && D.X<0 && D.X> -815;
        };
        if(Blocked(Truck.Get()) || Blocked(Hero))continue;
        P.X-=DeltaSeconds*1130;
        if(P.X<0)P.X+=50000;
        Van->SetActorLocation(P);
    }
}
void ACoastHUD::DrawHUD(){
    Super::DrawHUD();
    auto* Mode=GetWorld()->GetAuthGameMode<ACoastMode>();
    if(!Mode||!Canvas)return;
    const auto& D=Mode->State;
    FString Hint=Mode->Close?TEXT("E   Enter pickup"):TEXT("Walk to the red pickup");
    if(Mode->Driving){
        if(D.ready())Hint=FString::Printf(TEXT("E   Fill tank     %.2f GEN"),D.quote()/100.);
        else if(D.filled)Hint=FString::Printf(TEXT("Paid    Station %.2f    Fee %.2f GEN   |   E exit when stopped"),D.merchant/100.,D.fee/100.);
        else Hint=FString::Printf(TEXT("Fuel Bay   %.0f m    |    W drive   S reverse   A/D steer   Space brake"),D.distance());
    }
    DrawRect(FLinearColor(0.01f,.025f,.04f,.85f),22,22,635,86);
    DrawText(FString::Printf(TEXT("GENESIS   /   COAST     %d km/h     %.1f L     %.2f GEN"),int(std::abs(D.speed)*3.6),D.litres,D.funds/100.),FLinearColor::White,38,33,nullptr,1.3f);
    DrawText(Hint,FLinearColor(1,.65,.14),38,70,nullptr,1.12f);
}
