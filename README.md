# Focus Pet

A 3D anime-style critter that actually sits on your screen (not hidden in a toolbar popup),
runs Pomodoro sessions with you, levels up as you rack up focused minutes, and — if it
catches you opening a distracting site mid-session — crosses the page to tell you about
it.

No build step. A Manifest V3 Chrome extension in plain HTML/CSS/JS, plus one vendored
dependency: [Three.js](https://threejs.org) (MIT-licensed, `lib/three.module.min.js`),
used to render the pet as a real 3D, toon-shaded ("anime") character instead of a flat
sprite.

## How it works

- **Floating companion** — a content script injects the pet into every page as a small
  fixed-position widget (bottom-right by default). It blinks, occasionally does a little
  self-groom wiggle, and shows the live Pomodoro countdown next to it. Drag it anywhere;
  its position is remembered across tabs and sites.
- **Petting** — click it (without dragging) for a happy bounce and a couple of floating
  hearts. Purely for delight, no gameplay effect.
- **Pomodoro timer** — set focus/break minutes in Settings, start a session from the
  toolbar popup. The timer keeps running (via `chrome.alarms`) even if the popup is
  closed, and the on-page companion's countdown stays in sync via `chrome.storage`.
- **Pet + leveling** — finishing a focus session awards XP (2 XP per focus minute by
  default). Every 100 XP is a level. Leveling up unlocks outfit pieces you can equip
  from the popup (bandana → sunglasses → crown → cape).
- **The catch** — while a focus session is running, if the page you're on matches your
  distraction blocklist, the companion animates sliding to the center of the screen,
  the page dims behind it, and it drops a sarcastic line ("I see you. 👀") with a "Back
  to focus" button that sends you back. This is reactive, not preventive: the real page
  can be briefly visible before the pet notices and reacts — that's intentional, it's
  supposed to feel like it caught you, not like a wall you hit. Manage the blocklist in
  Settings (right-click the extension icon → Options, or the "Settings & blocklist" link
  in the popup).
- **The pet itself** — a real 3D model (not a loaded asset — built from primitive
  geometry: spheres, cones, a curved tube for the tail) rendered with Three.js and
  `MeshToonMaterial` for a cel-shaded, anime-style look: big head, big glossy eyes, soft
  rounded body. See `src/pet-three.js` for the build + the idle animation (gentle bob,
  tail sway, blinking).
- **Performance** — a WebGL context is real GPU/CPU cost, and this renders on every open
  tab plus the popup. To keep that in check, each instance pauses its render loop
  entirely while its tab is hidden (`document.visibilitychange`), so only the tab you're
  actually looking at is drawing.

## Install (unpacked, for development)

1. Open `chrome://extensions` (or the equivalent in any Chromium browser — Edge, Brave).
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this folder.
4. Pin the extension to your toolbar and click it to open the popup.

## Project layout

```
manifest.json              Manifest V3 config
background/service-worker.js   Timer logic + stats
src/state.js                Shared storage schema, XP/level math, blocklist helpers
src/pet-three.js             3D toon-shaded pet renderer (Three.js, no model file)
lib/three.module.min.js      Vendored Three.js r160 (MIT license, from threejs.org)
popup/                       Toolbar popup UI (pet, timer controls, outfits, stats)
options/                     Settings page (session lengths, blocklist, pet name)
content/pet-overlay.js       The on-page companion: idle animation, petting, dragging,
                              and the catch sequence
content/pet-overlay.css      Companion widget styling + animations (positioning,
                              dragging, the dim/bubble catch overlay — not the 3D model
                              itself, which draws to its own canvas)
```

`content/pet-overlay.js` is a classic (non-module) content script that dynamically
`import()`s `src/state.js` and `src/pet-three.js` from the extension at runtime (which
in turn statically imports `lib/three.module.min.js`) — that's why all three are listed
under `web_accessible_resources` in the manifest. Manifest V3 extensions can't load
scripts from a CDN at runtime (both a CSP restriction and a Web Store policy against
remote code), so Three.js is vendored locally rather than fetched from unpkg/a CDN.

## Known limitations / next steps

- Only one pet species (an original yellow critter) for now — `buildPetMesh()` in
  `src/pet-three.js` is one function; duplicating it for a cat/dog/fox/etc. and
  switching on a settings choice is straightforward.
- The camera framing, proportions, and lighting in `src/pet-three.js` are a first pass
  done without being able to see it render live in this environment — treat the angle,
  head/body ratio, and colors as a starting point to tune once you've actually looked
  at it in the browser.
- A WebGL context per tab is heavier than the old CSS/canvas version, even with the
  visibility-pause mitigation — worth keeping an eye on with many tabs open given a
  RAM-constrained machine. If it ever feels like too much, the render-loop/visibility
  logic lives entirely in `buildPet()` in `src/pet-three.js`, so capping the frame rate
  further or reverting to a lighter renderer for the on-page companion (while keeping
  Three.js just for the popup) is a contained change.
- The catch only triggers once per page load per focus session (edge-triggered). On
  single-page apps (Reddit, Twitter/X, etc.) that navigate without a full page reload,
  it won't retrigger if you keep clicking around inside the same site after dismissing it.
- Outfits are currently solid-color primitive meshes (a torus bandana, box sunglasses,
  cylinder crown, plane cape — see `buildOutfitMeshes()`). More visual variety is just
  more cases there.
- No Firefox build yet — Manifest V3 + dynamic `import()` in content scripts plus the
  `chrome.*` namespace would need a small compatibility shim (or a `browser.*` polyfill)
  to port over.
- Planned for GitHub: add a LICENSE (MIT, since this is meant to be free and shareable),
  a couple of screenshots/a GIF in the README, and maybe a second pet species once the
  core loop feels right.
