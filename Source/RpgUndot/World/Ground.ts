/** Ground height under a point: a downward trace against the landscape / world (visibility channel). */
import { ECollisionChannel, FCollisionQueryParams, FHitResult, FVector, type UWorld } from '@undot/core';

const Hit = new FHitResult();
const A = new FVector();
const B = new FVector();
const Params = new FCollisionQueryParams();
Params.bTraceComplex = true;

/** Z (cm) of the ground under (x, y) in cm, or `fallback` when nothing is hit. */
export function groundZ(world: UWorld, x: number, y: number, fallback = 0, from = 60000): number {
  A.X = x;
  A.Y = y;
  A.Z = from;
  B.X = x;
  B.Y = y;
  B.Z = -60000;
  if (world.LineTraceSingleByChannel(Hit, A, B, ECollisionChannel.ECC_Visibility, Params)) return Hit.ImpactPoint.Z;
  return fallback;
}
