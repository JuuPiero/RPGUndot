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

## 3. ~~No accessor for the viewport's DOM host~~ — resolved: `UWorld.GetGameViewport()`

- **What it was:** the game's UI (dialogue with portraits, menus, battle HUD, map) is HTML / CSS, and there was no
  API for the element the game viewport lives in. `Ui/Ui.ts` looked for the last `canvas.undot-hud` when the
  controller's BeginPlay built it — but in the editor's PIE level viewport the viewport client (and that canvas) is
  created by the level viewport a frame *after* BeginPlay, so the lookup failed, the UI fell back to
  `document.body` and covered the whole editor page (title, dialogue, fades, letterbox).
- **Engine fix:** `UWorld.GetGameViewport()` → `{ GetOverlayElement(), GetViewportSize(Out) }`, set by the world's
  game viewport client (PIE level viewport, New Window, standalone game; not Movie Render Queue clients) and cleared
  when it goes away (eject, Stop). The overlay element covers the play canvas, clips its content, and lets clicks on
  game DOM through without them reaching the viewport (no mouse capture).
- **What the game does now:** `Ui` re-checks `world.GetGameViewport()?.GetOverlayElement()` every frame and moves
  `#fb-ui` into it (detached while there is none, e.g. while ejected with F8); its 1280 × 720 panel is scaled to
  `GetViewportSize`.

## 3b. Walking judder — fixed (game tick order + engine sky bake)

- **Game side:** the game logic (leader sprite, followers, camera rig) ran in `PlayerTick`, i.e. *before*
  CharacterMovement moved the pawn that frame, so the sprite and the camera showed the previous frame's step. With
  frame times alternating 14 / 21 / 28 ms (144 Hz vsync multiples) every drawn step was wrong by one frame. Now
  `AFrostLateTick` (TG_PostUpdateWork) runs it after movement; smoothing is `1 - exp(-k·dt)`.
- **Engine side (Undot fix):** the analytic sky was re-baked on the CPU (30–40 ms in one frame) every time the
  clock stepped the sun by 0.25°, i.e. every 1–2 s. Undot now bakes an animated sky time-sliced over frames
  (`r.SkyLight.RealTimeReflectionCapture.TimeSlice`, like UE).
- **Measured** (web build, GTX 1650, holding D for 8 s): leader screen motion per frame sd 7.3–8.2 px → 1.3–2.1 px;
  leader speed sd 371–534 cm/s → equal to the pawn's (the sprite now follows the pawn exactly); no sky-bake frames
  left in the CPU profile.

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
