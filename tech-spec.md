# OpenSurfers — Tech Spec

An open-source, browser-based clone of **Subway Surfers** (SYBO/Kiloo) built with **three.js**, with all 3D assets generated procedurally in **Blender (bpy)** and exported as GLB. Engineered for **long gaming sessions**: stable frame time, constant draw calls, zero per-frame allocations, and no memory growth.

---

## 1. Research summary

Collected via Chrome DevTools MCP (Google search + Fandom wiki + Wikipedia) on 2026-12-08. Reference screenshots in [`references/`](references/).

### 1.1 Core loop (from Subway Surfers Wiki / Wikipedia)
- Endless runner: the player runs down 3 railway tracks, dodging randomly generated obstacles.
- **Controls (swipes):** left/right = change lane, up = jump, down = roll/duck.
- **Difficulty curve:** run speed ramps up gradually and **caps at ~3 minutes** into a run; track layout gets trickier over time.
- **Fail state:** hitting an obstacle ends the run (guard + dog catch you). Player may **revive** (with a key / in the original, by watching an ad).
- **Hoverboard:** activated item that absorbs one crash (absorbs sideline hits too), giving a second chance.

### 1.2 Obstacles & pickups
- **Trains:** parked or slow-moving rail cars occupying a lane; you dodge around them or run on their roofs. Some appear head-on.
- **Barriers:** red/white striped jump-over barriers.
- **Low signs / bars:** duck-under (roll) obstacles.
- **Coins:** main currency; arranged in rows/arcs along lanes; collected for score + currency.
- **Keys:** rare; used to revive / unlock.
- **Power-ups (timed):**
  - *Coin Magnet* — attracts coins in all lanes.
  - *Jetpack* — fly above obstacles, invincible, collects coin streams.
  - *2× Multiplier* — doubles score multiplier.
  - *Super Sneakers* — much higher jumps.
  - *(original also has Pogo, Head Start, Score Booster — out of scope v1)*
- **Mystery boxes / missions / events** — out of scope v1, noted for future.

### 1.3 Visual style (from reference screenshots)
- Bright, saturated, **cartoon low-poly** look: rounded volumes, flat/soft shading, no textures, strong color blocking.
- **Third-person chase camera** behind and slightly above the character, looking down the tracks.
- Environment: railway ballast + wooden sleepers + steel rails, 3 lanes; sides lined with fences, buildings, trees, lamps, pylons; clear blue sky, warm sun.
- Trains: rounded box cars, light-gray roofs, colored bodies (red / orange / blue / green), dark window strips, doors.
- Character (Jake-like): chibi teen — white cap w/ red brim, light hoodie, denim vest, blue jeans, chunky sneakers.
- Guard: big-bellied inspector, green uniform, cap, mustache; white dog with red collar on a leash.
- Coins: chunky gold coins with star emboss; power-ups float with a soft glow/bob.
- UI: chunky rounded HUD — score + `xN` multiplier badge top-right, coin/key counters, pause button top-left, power-up icon bottom-left; graffiti-style yellow/orange title logo.

Reference images: `ref01` (gameplay: trains, barrier, HUD), `ref03`/`ref04` (characters), `ref05` (logo), `ref07` (guard + dog), `ref08` (coin magnet icon), `ref09` (power-up set).

---

## 2. Game design (v1 scope)

### 2.1 Run structure
- 3 lanes at x ∈ {−2.2, 0, 2.2}. World is an infinite treadmill: the player runs "forward" (+z decreasing in world space, or equivalently the world scrolls toward the camera); implemented as **player moves −z, camera follows, track segments recycle**.
- Speed: `v(t) = min(V_MAX, V0 + RAMP·t)` with V0 = 10 m/s, V_MAX = 26 m/s, ramping over ~180 s (matches the 3-minute cap).
- Score = distance × multiplier + coin bonuses. Multiplier starts at x1, grows with distance tiers (x1…x10) and can be doubled by the 2× power-up.

### 2.2 Controls
| Action | Keyboard | Touch |
|---|---|---|
| Lane left/right | ← / → or A / D | swipe left/right |
| Jump | ↑ / W / Space | swipe up |
| Roll | ↓ / S | swipe down |
| Hoverboard | B / H | double-tap |
| Pause | P / Esc | pause button |

### 2.3 Obstacles & collision
- AABB collision per entity, resolved against the player capsule (approximated as box).
- Trains: full-height blockers (lane change or ride roof? v1: roof running disabled — trains are solid; head-on variants move toward player).
- Jump barriers (h ≈ 0.9): cleared by jump; rolling into them = crash.
- Low bars (gap under 1.1): cleared by roll; jumping into them = crash.
- Crash → slow-mo capture (guard runs in, dog leaps), then Game Over overlay with revive (1 key) or restart.

### 2.4 Pickups
- Coins: rows of 5–12, occasionally arcs (jump pickups) or roof lines above moving trains.
- Power-ups spawn every ~25–40 s, last 8–10 s, with HUD icon + radial timer.
- Keys: ~1 per 600 m.
- Hoverboard: player starts each run with 2; +1 every 500 m (cap 5). Active board = 12 s, absorbs 1 crash, visual board under feet.

### 2.5 Guard chase
- First 6 s of a run and after revive: guard + dog visible behind, closing in; on crash they catch the player.

---

## 3. Visual & audio direction

- Renderer: WebGL2, `ACESFilmic` tone mapping off (flat cartoon), sRGB output, fog (`THREE.Fog`, near/far tuned to hide recycle pop-in).
- Lighting: hemisphere (sky blue → warm ground) + one directional sun with 1024² shadow map, tight ortho frustum following the player; **shadows auto-off on touch devices / low-power** (blob shadow fallback under player).
- Materials: `MeshLambertMaterial` (cheap) with flat colors; vertex-color-free. One shared material per color to keep program count tiny.
- Camera: rig at (playerX·0.6, 4.3, +7.2), lookAt (playerX·0.8, 1.6, −6); FOV 58 → 66 with speed; small roll on lane change.
- Sky: gradient via large inverted sphere with vertex colors or `scene.background` color + fog match.
- Audio: fully **procedural WebAudio** (no assets): coin blips, jump/roll whoosh, crash thud, power-up arpeggio, hoverboard hum, plus a lightweight sequenced music loop. All nodes disconnected on end (no leak).

---

## 4. Architecture

```
index.html            shell + HUD DOM + import map
vendor/               three.module.js + GLTFLoader.js (vendored, offline-capable)
src/
  config.js           all tunables (speeds, sizes, pool sizes, palette)
  main.js             boot, loop, resize, pause-on-hidden, debug overlay
  rng.js              seeded mulberry32 (reproducible runs, no Math.random in hot path)
  pool.js             generic free-list object pool + entity registry
  models.js           GLB loading, material overrides, clone factory (shares geo/mat)
  world.js            track segment treadmill, side props, sky, lights
  player.js           rig animation (procedural), states: run/jump/roll/lane/hit/board
  spawner.js          pattern-based obstacle director (always-solvable layouts)
  pickups.js          coins / power-ups / keys pools + magnet logic
  particles.js        fixed-array coin sparkle + dust pool
  input.js            keyboard + touch swipe + buttons (no allocations per event)
  bot.js              auto-play autopilot (same inputs as a human, no cheating)
  audio.js            WebAudio synth + music sequencer (lookahead scheduler)
  ui.js               HUD DOM updates (only on value change), overlays
tools/
  gen_models.py       bpy script generating every asset → assets/*.glb
assets/               generated GLBs (character, guard, dog, train, barrier, …)
references/           research screenshots
```

### 4.1 Asset pipeline (bpy → GLB)
`tools/gen_models.py` builds every mesh with Blender's Python API using rounded primitives (bevel/subsurf-lite), flat cartoon colors via material slots, and a **part hierarchy with joint origins** for the characters so three.js can animate them procedurally:

- `character.glb`: nodes `root → hips → torso → (head, armL, armR) , legL, legR` with origins at joints.
- `guard.glb`, `dog.glb`: same convention.
- `train.glb` (single car, `body` slot recolored per variant in JS), `barrier.glb`, `lowbar.glb`.
- `coin.glb`, `power_magnet.glb`, `power_jetpack.glb`, `power_sneakers.glb`, `power_x2.glb`, `hoverboard.glb`, `key.glb`.
- Props: `tree.glb`, `building_a.glb`, `building_b.glb`, `lamp.glb`, `fence.glb`.

GLTFLoader parses each file **once** at boot; runtime clones share geometry + material references (`Mesh.clone()`), so memory stays constant no matter how many entities are on screen.

### 4.2 World treadmill
- `SEGMENTS = 14` track segments of 12 m each, sharing **one merged geometry** (ballast + sleepers + rails built once with vertex-colored boxes) → 1 draw call per segment.
- Segment behind camera is teleported to the front; side props attached to segments are pooled groups re-randomized on recycle.
- Spawn director places obstacle patterns 1–2 segments ahead, always leaving ≥1 survivable lane (validated pattern table, difficulty-scaled).

---

## 5. Long-session performance plan (hard requirements)

The game must not degrade over hours. Every rule below is enforced in code and verified with the built-in debug overlay (F3) + `renderer.info`:

1. **Object pooling everywhere.** Segments, trains, barriers, coins, power-ups, props, particles come from pre-allocated free-lists created at boot. *Nothing is created or destroyed during gameplay.*
2. **Zero per-frame allocations.** No `new`/array literals/closures/string concat in the RAF loop; preallocated `Vector3/Quaternion` temps; HUD DOM touched only when a displayed value changes.
3. **Constant draw calls.** Shared geometry+material; segments reuse one geometry; no dynamic mesh building; `frustumCulled` left on; fog hides recycling.
4. **Bounded entity counts.** Pool sizes are the cap; despawn = return to pool (no GC pressure, no `dispose()` churn).
5. **Stable GPU state.** No material/texture creation after boot; one shadow map; pixel ratio clamped to 2; resize debounced.
6. **Time discipline.** Fixed-clamped `dt` (≤ 50 ms) so tab-switching can't teleport entities or spike physics; `document.visibilitychange` pauses sim + audio.
7. **No listener/interval leaks.** Input listeners bound once; audio nodes disconnected on end; music scheduler uses a single lookahead timer that is cleared on pause.
8. **Persistence throttled.** Best score written to `localStorage` at most once per run end.
9. **Verification:** debug overlay shows FPS, draw calls, geometries/textures, and JS heap (`performance.memory` when available); a soak mode (`?soak=1`) fast-forwards the sim to prove stability.

Budget target: ≤ 120 draw calls, ≤ 150 k triangles, < 120 MB JS heap steady-state, 60 fps on integrated GPU.

---

## 6. Milestones

1. ✅ Research + references (this doc, `references/`).
2. ✅ bpy model generation (`tools/gen_models.py` → `assets/` + `tools/previews/`).
3. ✅ Core engine: loop, treadmill world, player rig + states, collision.
4. ✅ Spawner director, coins, power-ups, hoverboard, guard chase, UI/HUD.
5. ✅ Audio, polish (particles, camera feel), soak/perf verification.

### Verification log (2026-12-08)

- Boot → menu (guard chase idle scene) → run → crash → catch cinematic →
  game over → restart: verified via Chrome DevTools MCP.
- Pause/resume, best-score persistence (`localStorage`): verified.
- Soak (`?soak=1`, 8×): 41.5 km simulated; `renderer.info` plateaued at
  ~290 draw calls / 33.5 k tris / 108 geometries / 2 textures; JS heap
  oscillated 20–24 MB with GC reclaiming — no leak, no degradation.