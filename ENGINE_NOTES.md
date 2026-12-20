# Engine notes (Undot)

Things found while building *The Frostbound Crown*. The game never patches the engine: each item says what the
game does instead, and how to reproduce it. Checked against Undot `7cc553a` (web build, Chrome on a GTX 1650).

## 1. Post-process vector settings silently accept arrays → a black frame

- **What:** writing `ColorSaturation = [s, s, s, 1]` / `ColorContrast = [...]` / `SceneColorTint = [r, g, b]` into a
  camera's `PostProcessSettings` (the same shape `FinalPostProcessSettings` uses) is accepted without a word.
  The blend (`PostProcess.ts` `BlendPostProcessSettings`) then reads `v.X` / `t.R` of the array → `NaN` in the
  grading uniforms → the whole 3D view renders black. The UI on top still works, so it looks like a camera / level
  problem.
- **Where:** `packages/core/src/Components/PostProcess.ts` (vector + tint blend loops).
- **Repro:** in any level, `Camera.PostProcessSettings.bOverride_ColorSaturation = true;
  (Camera.PostProcessSettings as any).ColorSaturation = [1, 1, 1, 1];` → black image.
- **Suggestion:** accept arrays (convert), or log once in development when a vector / colour setting isn't an
  `FVector4` / `FLinearColor`.
- **What the game does:** `CameraRig.setGrade` writes `new FVector4(...)` / `new FLinearColor(...)`.

## 2. First load of the web build waits ~30 s on shader compilation

- **What:** the cold first load of the staged web build (46 MB, 37 MB of it content) stays on the
  loading screen for 35–45 s. The log says `Still 0 payloads loading after 30 s — starting anyway`: every
  payload is in, so the wait is `GetPendingShaderCount() > 0` hitting the 30 s cap in `GameEngine.WaitForContent`,
  then up to 10 s more in `WaitForShaders`.
- **Repro:** `undot build E:/Workspace/ts/RpgUndot --target web`, serve `Saved/StagedBuilds/Web`, open it in a
  fresh Chrome profile with the GPU on (`UNDOT_E2E_GPU=1 node scripts/e2e/editor.mjs <url> <out> "wait|40000;shot|a"`).
- **Probably:** many material permutations (anime toon materials × landscape layers × foliage × Niagara sprite
  materials) compiled up front. A progress line naming the shader count, or compiling distant / hidden
  materials after the first frame, would help.
- **What the game does:** nothing; the title screen fades in once the engine hands over.

## 3. No widget for raw HTML in UMG / no accessor for the viewport's DOM host

- **What:** the game's UI (dialogue with portraits, menus, battle HUD, map) is easiest as HTML / CSS, but UMG has
  no "HTML widget" and there is no API that returns the element the game viewport lives in.
- **What the game does:** `Ui/Ui.ts` finds the last `canvas.undot-hud` and appends its own `#fb-ui` overlay to that
  canvas's parent (a 1280 × 720 panel scaled to fit). It works in the editor's PIE viewport and in builds, but
  depends on a class name that isn't an API.
- **Suggestion:** `UGameViewportClient.GetOverlayElement()` (or a `UHtmlWidget`) for game-owned DOM.

## 4. Build hint: "Physics backend 'Builtin' would do"

- **What:** the build report says nothing simulates physics, so the Builtin backend would save ~4 MB. The game only
  uses CharacterMovement (sweeps against the landscape / props) and line traces (`Ground.ts`). Not switched: the
  default backend is what the game was play-tested with. Worth a try for the owner (Project Settings ▸ Physics).

## 5. Material `Custom` node + VectorParameter: output 0 is RGB

- **What:** like UE, a VectorParameter's first output is RGB (float3); wiring it to a `Custom` input and reading
  `.a` in HLSL compiles to garbage / 0. UE5 has the extra RGBA output (index 5) and Undot follows that — correct,
  but easy to miss from script-generated graphs.
- **What the game does:** the generator's `Kit.Custom` takes `[expression, outputIndex]` inputs and passes 5 for
  colours with alpha (`Tools/Generator/kit/Kit.ts`).

## 6. Sprite plane orientation

- **What:** a sprite drawn on the engine's 100 × 100 cm Plane, standing up and facing a camera that looks along
  +X, needs `FRotator(90, 0, 0)` with the plane's local X running up the image. Found by test (rendered frames),
  not from docs. Not a bug — noting it because the axes of the basic shapes aren't documented.

## Not engine bugs, but choices the owner may want to know about

- **Cutscenes are scripted, not Sequencer:** every scene (camera shots, walking actors, emotes, FX, music, fades,
  letterbox, weather / time changes) is a command list in the story JSON, run by `Game/Story.ts` + `World/Game.ts`.
  Branching dialogue and game state are mixed into the same scenes, which Level Sequences can't express without
  Blueprint glue; a writer edits one file.
- **One persistent level, no World Partition:** Aldmere is ~1 km × 0.5 km of landscape; streaming wasn't needed for
  memory or frame time at that size (see DESIGN.md ▸ Performance).
- **The game reads input itself** (window key listeners + `navigator.getGamepads()`, `Game/Input.ts`), so its DOM
  menus work whatever element has the focus.
