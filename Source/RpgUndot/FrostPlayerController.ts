import { APlayerController, EKeys, FVector, UCLASS } from '@undot/core';

/** Reads the keyboard / gamepad every frame and drives the game. */
@UCLASS({ Blueprintable: true })
export class AFrostPlayerController extends APlayerController {
  private readonly Dir = new FVector();
  override PlayerTick(DeltaTime: number): void {
    super.PlayerTick(DeltaTime);
    const P = this.GetPawn();
    if (!P) return;
    const x = (this.IsInputKeyDown(EKeys.W) || this.IsInputKeyDown(EKeys.Up) ? 1 : 0) - (this.IsInputKeyDown(EKeys.S) || this.IsInputKeyDown(EKeys.Down) ? 1 : 0);
    const y = (this.IsInputKeyDown(EKeys.D) || this.IsInputKeyDown(EKeys.Right) ? 1 : 0) - (this.IsInputKeyDown(EKeys.A) || this.IsInputKeyDown(EKeys.Left) ? 1 : 0);
    this.Dir.X = x;
    this.Dir.Y = y;
    if (x || y) P.AddMovementInput(this.Dir, 1);
  }
}
