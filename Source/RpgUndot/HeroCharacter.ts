import { ACharacter, UCLASS } from '@undot/core';

/** The party leader in the field: an invisible capsule walking the landscape with collision. Its pixel sprite and the
 *  camera rig are driven by the game (World/Field.ts, World/CameraRig.ts). */
@UCLASS({ Blueprintable: true })
export class AHeroCharacter extends ACharacter {
  constructor() {
    super();
    this.GetCapsuleComponent().InitCapsuleSize(34, 90);
    this.bUseControllerRotationPitch = false;
    this.bUseControllerRotationYaw = false;
    this.bUseControllerRotationRoll = false;
    const Move = this.GetCharacterMovement();
    Move.bOrientRotationToMovement = false;
    Move.MaxWalkSpeed = 520;
    Move.MaxAcceleration = 3000;
    Move.BrakingDecelerationWalking = 4000;
  }
}
