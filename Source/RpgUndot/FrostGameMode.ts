import { AGameModeBase, UCLASS } from '@undot/core';
import { AHeroCharacter } from './HeroCharacter';
import { AFrostPlayerController } from './FrostPlayerController';

/** The game mode of The Frostbound Crown: the hero pawn, the controller that runs the whole game (field, menus, battles). */
@UCLASS({ Blueprintable: true })
export class AFrostGameMode extends AGameModeBase {
  constructor() {
    super();
    this.DefaultPawnClass = AHeroCharacter;
    this.PlayerControllerClass = AFrostPlayerController;
  }
}
