import { APlayerController, UCLASS } from '@undot/core';
import { Game } from './World/Game';

/** Runs the whole game (World/Game.ts): title, field, scenes, battles and menus. The view is the game's camera rig. */
@UCLASS({ Blueprintable: true })
export class AFrostPlayerController extends APlayerController {
  Game: Game | null = null;
  override BeginPlay(): void {
    super.BeginPlay();
    const W = this.GetWorld()!;
    this.Game = new Game(W, this.GetPawn());
    this.SetViewTarget(this.Game.rig.Actor);
    (globalThis as unknown as { __frost: Game }).__frost = this.Game;
    void this.Game.start();
  }
  override PlayerTick(DeltaTime: number): void {
    super.PlayerTick(DeltaTime);
    if (!this.Game) return;
    // the pawn may be possessed after BeginPlay
    if (!this.Game.field.pawn) this.Game.field.pawn = this.GetPawn();
    this.Game.tick(DeltaTime);
  }
}
