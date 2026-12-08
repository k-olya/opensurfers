### human-generated readme

demo available at [https://k-olya.github.io/opensurfers/](https://k-olya.github.io/opensurfers/)

this game was one-shot in an hour by opencode + qwen4-35b-a3b ud q4kxl on a machine that generates 75tok/s on average with llama.cpp

initial prompt:
```
please write a subway surfers clone in three.js. use chrome devtools mcp to conduct a research with google in order to collect data about features and visual style of the game. if encounter a captcha, prompt me to solve it. write a tech-spec.md and collect reference images. then, use blender (bpy) to generate mobile-ready models (low poly but not low quality). then write the code. it's important to support long gaming sessions (no performance drops after a while)
```

follow-up prompt:
```
good job! now create a git repo with a readme, mit license and initial commit. then, create auto mode (the game plays itself): can be activated/deactivated at any time, and continues infinitely not by allowing the bot to cheat, but by restarting when the bot fails. make the bot simple but more or less good at playing the game
```

total context used: 206k tokens, 0 compactions

_AI from now on_

# OpenSurfers

An open-source, browser-based endless runner inspired by the *subway runner*
genre, built with **three.js**. All 3D models are generated procedurally with
**Blender (bpy)** — no third-party assets. See [`tech-spec.md`](tech-spec.md)
for the full design document and research summary.

## Run it

Any static file server works (modules + GLB fetches need HTTP, not `file://`):

```sh
python3 tools/serve.py          # dev server with no-cache headers
# or: python3 -m http.server 8734
```

Then open http://localhost:8734/

### Options

| URL / key            | effect                                    |
| -------------------- | ----------------------------------------- |
| `?soak=1`            | 8× speed + auto-revive (stability testing)|
| `F3`                 | stats overlay (fps, draw calls, heap)     |
| `M`                  | mute / unmute                             |
| `P` / `Esc`          | pause                                     |
| `T` / 🤖 button      | toggle auto-play (bot)                    |

## Auto-play mode

Press `T` (or the 🤖 button) at any time — from the menu, mid-run, or after a
crash — to hand control to the bot. It plays with the *same inputs a human
has* (lane changes, timed jumps/rolls, hoverboard as last resort); it never
teleports, invincibility-cheats or edits state. It plans lanes from
time-to-arrival of upcoming obstacles, times jumps/rolls from the actual jump
physics, and when everything is safe it detours to grab coins. When the bot
crashes, the run simply restarts, so it plays on forever.

## Controls

| Action        | Keyboard          | Touch        |
| ------------- | ----------------- | ------------ |
| Lane change   | ← → / A D         | swipe ← →    |
| Jump          | ↑ / W / Space     | swipe ↑      |
| Roll          | ↓ / S             | swipe ↓      |
| Hoverboard    | B / H             | double-tap   |

## Regenerate the models

```sh
pip install bpy            # Blender as a Python module
python3 tools/gen_models.py
```

Writes `assets/*.glb` plus `tools/previews/*.png` (per-model renders).

## Long-session engineering

The world is a treadmill (the player stays near the origin, entities recycle),
everything is pooled at boot, and the RAF loop is allocation-free. Verified
with a 90 s `?soak` run (~25 min of game time): draw calls, geometries,
textures and JS heap all plateau — see tech-spec §5.
