import { ACharacter, FRotator, UCameraComponent, UCLASS, USpringArmComponent } from '@undot/core';

/** The party leader in the field: a capsule walking on the landscape, an HD-2D camera on a fixed boom. */
@UCLASS({ Blueprintable: true })
export class AHeroCharacter extends ACharacter {
  readonly CameraBoom = this.CreateDefaultSubobject(USpringArmComponent, 'CameraBoom');
  readonly Camera = this.CreateDefaultSubobject(UCameraComponent, 'Camera');

  constructor() {
    super();
    this.GetCapsuleComponent().InitCapsuleSize(34, 90);
    this.bUseControllerRotationPitch = false;
    this.bUseControllerRotationYaw = false;
    this.bUseControllerRotationRoll = false;
    const Move = this.GetCharacterMovement();
    Move.bOrientRotationToMovement = false;
    Move.MaxWalkSpeed = 420;
    this.CameraBoom.SetupAttachment(this.RootComponent);
    this.CameraBoom.bInheritPitch = false;
    this.CameraBoom.bInheritYaw = false;
    this.CameraBoom.bInheritRoll = false;
    this.CameraBoom.TargetArmLength = 1700;
    this.CameraBoom.SetRelativeRotation(new FRotator(-30, 0, 0));
    this.CameraBoom.bDoCollisionTest = false;
    this.Camera.SetupAttachment(this.CameraBoom, USpringArmComponent.SocketName);
    this.Camera.FieldOfView = 34;
  }
}
