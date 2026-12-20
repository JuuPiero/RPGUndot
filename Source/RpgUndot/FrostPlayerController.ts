import { AActor, APlayerController, EEndPlayReason, ETickingGroup, UCLASS } from '@undot/core';
import { Game } from './World/Game';

/**
 * Runs the game's frame after everything moved (TG_PostUpdateWork, before the camera manager reads the view). The pawn's
 * CharacterMovement ticks after the player controller (UE's order), so a frame run from PlayerTick placed the sprites and
 * the camera at the pawn's previous position: drawn with the previous frame's step, which judders whenever frame times
 * vary. Movement input given here is consumed by the next frame's CharacterMovement (the same latency as before).
 */
@UCLASS()
export class AFrostLateTick extends AActor {
  OnTick: ((dt: number) => void) | null = null;
  constructor() {
    super();
    this.PrimaryActorTick.bCanEverTick = true;
    this.PrimaryActorTick.TickGroup = ETickingGroup.TG_PostUpdateWork;
    // like the player controller: menus keep running while the world is paused
    this.PrimaryActorTick.bTickEvenWhenPaused = true;
  }
  override Tick(DeltaSeconds: number): void {
    super.Tick(DeltaSeconds);
    this.OnTick?.(DeltaSeconds);
  }
}

/** Runs the whole game (World/Game.ts): title, field, scenes, battles and menus. The view is the game's camera rig. */
@UCLASS({ Blueprintable: true })
export class AFrostPlayerController extends APlayerController {
  Game: Game | null = null;
  private Late: AFrostLateTick | null = null;
  override BeginPlay(): void {
    super.BeginPlay();
    const W = this.GetWorld()!;
    this.Game = new Game(W, this.GetPawn());
    this.SetViewTarget(this.Game.rig.Actor);
    (globalThis as unknown as { __frost: Game }).__frost = this.Game;
    this.Late = W.SpawnActor(AFrostLateTick, null);
    if (this.Late) this.Late.OnTick = (dt) => this.GameTick(dt);
    void this.Game.start();
  }
  override EndPlay(Reason: EEndPlayReason): void {
    if (this.Late) this.Late.OnTick = null;
    super.EndPlay(Reason);
  }
  private GameTick(DeltaTime: number): void {
    if (!this.Game) return;
    // the pawn may be possessed after BeginPlay
    if (!this.Game.field.pawn) this.Game.field.pawn = this.GetPawn();
    this.Game.tick(DeltaTime);
  }
}
