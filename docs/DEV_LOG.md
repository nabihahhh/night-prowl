# Night Prowl: Developer Log

One entry per milestone/task. The newest entry is at the bottom.
Status values: READY FOR REVIEW, CHANGES REQUESTED, APPROVED. Testing status belongs in `docs/TEST_REPORT.md`.

---

## M1: Scaffold and loop (T1.1 to T1.5)

**Status:** APPROVED (docs/REVIEW.md, review of M1 + M2)
**Target ACs:** 1, 2, 5 (partial: config, rng), 27, 31 (partial: URL params read)

### What was built
- **T1.1** `package.json`: `"type": "module"`, `"engines": { "node": ">=22" }`, `private: true`, scripts `start` (`node tools/serve.js`) and `test` (`node --test "tests/unit/*.test.js"`).
- **T1.2** `tools/serve.js`: zero-dependency static server on port 8080 (`node:http`, `node:fs`, `node:path` only). Serves `.js` as `text/javascript`, maps `/` to `index.html`, ignores the query string (so `/?seed=42&manual=1` works), sends `Cache-Control: no-cache`, and refuses path traversal outside the project root with 403. Port can be overridden with `PORT`.
- **T1.3** `index.html` + `style.css`: dark page, centred 320x240 canvas scaled to 960x720 (exactly 3x) with `image-rendering: pixelated`. A `<noscript>` hint explains the need for `npm start` / the Python fallback. The favicon is an empty `data:` URI so the browser does not request `/favicon.ico` (that would be a 404 console error, see AC 4).
- **T1.4** `src/config.js`: all constants (logical size, HUD height, play area, DT, player speed/size, item size/cap/points, colours). The object is deep-frozen. `src/rng.js`: `createRng(seed) -> { seed, next(), range(a,b), int(a,b) }` using mulberry32; `int` is inclusive on both ends, `range` is `[a, b)`. Tests in `tests/unit/rng.test.js` (determinism, different seeds, seed normalisation, value ranges, int covers both ends, rough uniformity).
- **T1.5** `src/main.js`: fixed-timestep loop (accumulator + `requestAnimationFrame`, `DT = 1/60`, real frame time capped at 0.25 s), reads `?seed=<int>` (default `Date.now()`) and `?manual=1` (no rAF loop at all), sets `imageSmoothingEnabled = false`, clears to the night background colour `#0b0a24`.

### Decisions
- Real elapsed time per frame is capped (`MAX_FRAME_TIME`) so returning to a background tab does not run hundreds of catch-up steps.
- `createRng` exposes the normalised `seed` so `getState()` can report which seed is running (useful in bug reports).

---

## M2: Core logic, player, items, test harness (T2.1 to T2.6)

**Status:** APPROVED (docs/REVIEW.md, review of M1 + M2)
**Target ACs:** 3, 4, 5, 6, 7 (except the dog count, see "Open points"), 11, 12, 13, 14 (logic only; the sprite flip is M4), 15, 16, 17 (items/player/score; dogs are M3), 30, 31

### What was built
- **T2.1** `src/collision.js`: `clamp`, `rectsOverlap` (positive-area overlap; touching edges do not count), `rectInside`, `clampRectInside` (returns a new `{x, y}`), `expandRect`. Tests in `tests/unit/collision.test.js`.
- **T2.2** `src/game.js` (pure, no DOM):
  - `createGame(seed)` returns a `title`-mode state: `{ mode, seed, score, lives, level, time, player:{x,y,w,h,facing,invuln}, items, dogs, rng }`.
  - `startGame(state)` resets score 0, lives 3, level 1, time, player at the centre start position, `dogs = []`, and fills items to `ITEM_CAP` (3). The RNG is not reseeded on restart, so a whole session is deterministic for one seed.
  - `update(state, input, dt)` mutates and returns the state. `title`/`gameover` + `start` -> `startGame`. `playing`: moves the player (diagonal normalised by dividing by `hypot(dx, dy)`, clamped to the play area below the HUD), updates `facing` on horizontal movement only, collects every overlapping item (+10 fish, +25 yarn) and refills to the cap.
  - `spawnItem(state)` / `fillItems(state)`: type is yarn with probability 0.3, otherwise fish. Up to 100 random positions are tried; a position is rejected if it overlaps the player (grown by an 8 px margin) or another item. If all tries fail (practically impossible) the item goes to the play-area corner farthest from the player, so it still never overlaps the player.
- **T2.3** `src/input.js`: `createInput(window)` maps `KeyboardEvent.code` Arrow keys + WASD to `up/down/left/right` and Enter/NumpadEnter/Space to an edge-triggered `start` (ignores key auto-repeat; consumed by `read()`). `preventDefault` on arrows and Space for both keydown and keyup. Held keys are cleared on window `blur`.
- **T2.4** `window.__nightProwl` in `src/main.js`: `getState()` (JSON-safe copy without `rng`), `reset(seed?)` (fresh title-mode game; uses the URL seed when no seed is given), `start()`, `step(frames = 1, input = {})`, `setState(patch)` (shallow `Object.assign`, an `rng` key is ignored), `config`. Every method except `config` returns the new snapshot and re-renders.
- **T2.5** `tests/unit/game.test.js`: module import in Node (AC 5), modes and start/restart, movement in all 4 directions, exact straight speed, diagonal within 1%, opposite keys cancel, walls in every direction, 5000-step random input stays in bounds, facing, fish +10 / yarn +25, refill to cap and never on the player (300 collections, 200 seeds, crowded fallback), simultaneous pickups, edge-touch does not collect, determinism with 3000 random inputs.
- **T2.6** Playwright: `@playwright/test` devDependency (^1.65.2), Chromium installed with `npx playwright install chromium`. `playwright.config.js` (Chromium only, `baseURL` `http://localhost:8080`, `webServer` runs `node tools/serve.js`, reuses a running server outside CI). Script `test:e2e: playwright test`. `tests/e2e/smoke.spec.js` loads `/?seed=42&manual=1` and checks: HTTP 200, hook functions + `config` present, `mode === 'title'`, snapshot has no `rng` and `seed === 42`, canvas is 320x240, no console errors, no `pageerror`, every request is same-origin and ends in `/`, `.html`, `.css` or `.js`.
- `src/render.js`: TEMPORARY placeholder renderer (allowed by the plan for M2). Coloured rectangles for player (white), fish (blue), yarn (pink) and dogs; HUD text for score/lives/level; title text ("NIGHT PROWL", "Arrows / WASD to move", "Press Enter or Space to start"); game-over text. Replaced in M4.

### Decisions / deviations to review
- **`step()` also merges the live keyboard.** `step(frames, input)` ORs the given input with keys physically held in the page and a pending Enter/Space press. With no keys held this is exactly "advance N steps with the given input". It lets the Tester do real-key E2E checks (AC 11) under `?manual=1`, e.g. `keyboard.down('KeyA')` then `step(20)`. Flag it if you prefer strict input-only stepping.
- Hook methods return the snapshot (the plan does not say what they return; returning it saves a round-trip in tests).
- `state.seed` is an extra state field (number, JSON-safe).
- Player hitbox = 16x16 (sprite size), item hitbox = 12x12. Tuning is M5.

### Open points (not guessed, reported to the Planner)
- **AC 7 says "exactly 1 dog"**, but dogs are M3 (T3.1). In M2, `startGame` sets `dogs = []`, so the "exactly 1 dog" part of AC 7 (and dog positions in AC 17) can only pass after M3.

### Files
- `package.json`, `package-lock.json`, `playwright.config.js`
- `tools/serve.js`
- `index.html`, `style.css`
- `src/config.js`, `src/rng.js`, `src/collision.js`, `src/game.js`, `src/input.js`, `src/render.js`, `src/main.js`
- `tests/unit/rng.test.js`, `tests/unit/collision.test.js`, `tests/unit/game.test.js`
- `tests/e2e/smoke.spec.js`

### How to run
```
npm start                     # http://localhost:8080 (or: python -m http.server 8080)
npm test                      # unit tests, no install needed (Node 22+)
npm install                   # once, for Playwright
npx playwright install chromium
npm run test:e2e              # starts the server itself, runs tests/e2e in headless Chromium
```
Useful URLs: `http://localhost:8080/?seed=42` (fixed seed), `http://localhost:8080/?seed=42&manual=1` (frozen until `__nightProwl.step()`).

### Developer run results (not a substitute for the Tester)
- `npm test`: 39 tests, 5 suites, 39 pass, 0 fail (Node v22.20.0, Windows 11).
- `npm run test:e2e`: 1 spec, 1 passed (Chromium, headless).
- Ad-hoc check in headless Chromium: Enter + `step()` starts play with 3 items, held `KeyA` moves left and sets `facing: 'left'`, held `ArrowDown` moves down, `?manual=1` state unchanged after 300 ms, `imageSmoothingEnabled === false`, no page scroll from arrow keys, the auto loop moves the cat in real time, no console errors.

---

## M2 review fixes (F1 to F6) + M3: Dogs, lives, difficulty, game over (T3.1 to T3.4)

**Status:** APPROVED (docs/REVIEW.md, review of M2 fixes + M3)
**Target ACs:** 7 (now including "exactly 1 dog"), 8, 9 (logic: `mode`/`score` on game over; the real screen is M4), 10, 17 (now including dog positions), 18, 19 (logic; a placeholder blink is drawn, the sprite blink is M4), 20, 21, 22, 23, 24

### Review fixes (docs/REVIEW.md, M1 + M2)
| ID | Fix |
|---|---|
| F1 | `src/input.js` tracks held keys per `KeyboardEvent.code` in a `Set`; `read()` derives `up/down/left/right` from it. Holding `KeyA` + `ArrowLeft` and releasing one keeps moving left. Test: `tests/unit/input.test.js` ("F1: ..."). |
| F2 | Removed the unused `held()` and its JSDoc mention. |
| F3 | Removed the hard-coded 960x720 from `style.css`. `src/main.js` sets the canvas CSS size to `WIDTH*SCALE x HEIGHT*SCALE` from `CONFIG.SCALE` (comments in both files). E2E: "canvas display size comes from CONFIG.SCALE". |
| F4 | `spawnItem` fallback: after the random tries, a deterministic 4 px grid search picks the free spot (clear of the player zone and every item) farthest from the player. Only if the grid is completely full (the game never gets there) does it use the farthest corner, which still never overlaps the player; this is stated in the comment. Tests: "fallback grid search avoids the player and other items..." (RNG stub forces the fallback, all four corners occupied) and "...crowded area" (100 items, none overlapping each other or the player). |
| F5 | `__nightProwl.setState()` ignores `seed` as well as `rng`; JSDoc says `reset(seed)` is the only way to change the seed. E2E: "setState ignores seed...". |
| F6 | Added `.gitignore` with `node_modules/`, `test-results/`, `playwright-report/`. |
| F7 | No change (informational, per the Reviewer). |
| F8 | For the Tester. |

### M3: what was built
- **Config** (`src/config.js`): `INVULN_TIME 1.5`, `BLINK_INTERVAL 0.1`, `LEVEL_POINTS 100`, `MAX_LEVEL 10`, `DOG_SIZE 16`, `DOG_BASE_SPEED 40`, `DOG_SPEED_STEP 0.12`, `DOG_COUNTS` table (level 1 -> 1, 3 -> 2, 6 -> 3), `DOG_TURN_MIN/MAX 1.5/3.5 s`, `DOG_SPAWN_MIN_DIST 64`, `DOG_SPAWN_TRIES 50`, `ITEM_FALLBACK_GRID 4`.
- **T3.2** `src/game.js` exports `levelFor(score)` (`min(10, 1 + floor(score/100))`), `dogSpeedFor(level)` (`40 * (1 + 0.12 * (level - 1))`, so 40 -> 83.2 px/s; the cat is 90 px/s), `dogCountFor(level)` (from `DOG_COUNTS`). A private `syncDogs(state)` runs every playing step after collecting: it recomputes the level; on a change it rescales every dog's velocity to the new speed keeping its direction; then it spawns dogs until `dogs.length === dogCountFor(level)`. Running it every step (not only on a score change) means a test's `setState({score})` is picked up by the next `step()`.
- **T3.1** `spawnDog(state)` (exported for tests): random edge (top/bottom/left/right) and random point along it, the rect flush with that edge, retried until the centre-to-centre distance to the player is at least 64 px; fallback is the play-area corner farthest from the player (always >= ~180 px). Heading: towards the garden centre +/- 45 degrees ("runs in from the edge"), speed `dogSpeedFor(level)`, `turnTimer` random in [1.5, 3.5) s. `moveDog`: straight line, clamp + reflect on each wall, new random heading (same speed) when `turnTimer` runs out. All randomness uses `state.rng`.
- **T3.3** Lives and invulnerability: `tickInvuln` counts `player.invuln` down each step (float drift below 1e-9 snaps to 0, so the window is exactly 90 steps = 1.5 s). `checkHits` (last in the step): if not invulnerable and the player overlaps any dog, `lives -= 1`, `invuln = 1.5`; at 0 lives `mode = 'gameover'`, after which `update` only reacts to `start`, so nothing moves. `startGame` now also creates exactly 1 dog via the same edge spawn, so round start and restart both satisfy AC 7/10/24.
- Step order in `playing`: time -> invuln countdown -> player move -> dog moves -> collect items -> `syncDogs` -> hit check.
- `src/render.js` (still the placeholder): the player rect blinks (hidden on every other 0.1 s slice) while `invuln > 0`. The real sprite blink is M4.
- **T3.4** Tests (see below).

### Tests added
- `tests/unit/game.test.js`: round start has exactly 1 dog (AC 7) and restart too; `levelFor` table; `dogSpeedFor` strictly rising 2..10 and matching the formula; `dogCountFor` 1/1/2/2/2/3..3; 200 seeds: start dog on an edge, >= 64 px, inside, level-1 speed; 6000-step ramped run: dogs inside, speed > 0 and equal to the current level speed every step, ends at level 10 with 3 dogs; dogs move every step; wall bounce; random turn; level follows score; dog count per level 1..10; level-up keeps heading and changes speed; ramp dogs on an edge and >= 64 px for 50 seeds x 5 player positions (corners + centre); `spawnDog` fallback with an RNG stub; hit = exactly -1 life and 1.5 s i-frames; no life lost for steps 1..89, lost at step 90; any dog counts; 3rd hit -> gameover and a frozen state for 120 steps of input; restart from gameover resets everything incl. 1 dog; determinism of dog positions over a 4000-step ramped run and at round start (AC 17).
- Existing tests that are not about dogs now call `shield(s)` (sets a huge `invuln`) so a random dog hit cannot end the round mid-test.
- `tests/unit/input.test.js` (new, for F1): mapping of all 8 movement keys, F1 two-keys case, edge-triggered start for Enter/Space/NumpadEnter, auto-repeat ignored, `preventDefault` on arrows + Space only, blur releases keys, `dispose()`. Runs in Node with a plain `EventTarget` (no DOM needed). Note: this file is not in the plan's file list; it is a unit test of an existing module.
- `tests/e2e/smoke.spec.js`: three extra tests: canvas size = 320x240 x `CONFIG.SCALE` (F3, AC 27), a real Enter + `step(1)` gives playing/0/3/1 with exactly 1 dog >= 64 px away (AC 7, 24), `setState({seed})` is ignored (F5).

### Files changed
- New: `.gitignore`, `tests/unit/input.test.js`
- Changed: `src/config.js`, `src/collision.js` (added `centerDistance`), `src/game.js`, `src/input.js`, `src/main.js`, `src/render.js`, `style.css`, `tests/unit/game.test.js`, `tests/e2e/smoke.spec.js`

### How to run
Same as M2: `npm test`, then `npm run test:e2e` (after `npm install` and `npx playwright install chromium`). To watch dogs and the ramp by hand: `npm start`, open `http://localhost:8080/?seed=42`, or in the console under `?manual=1`: `__nightProwl.start(); __nightProwl.setState({score: 500}); __nightProwl.step(1)` -> level 6, 3 dogs.

### Notes for review
- Hitboxes are still the full 16x16 rects for cat and dogs; that can feel harsh. Tuning is T5.1.
- Dogs are never removed if the score is lowered through `setState` (the game itself never lowers the score), so "exactly N dogs" holds for real play and for tests that raise the score.

### Developer run results (not a substitute for the Tester)
- `npm test`: 68 tests, 68 pass, 0 fail (Node v22.20.0, Windows 11).
- `npm run test:e2e`: 4 tests, 4 passed (Chromium, headless). `test-results/` deleted afterwards.
- Ad-hoc headless Chromium (`?seed=42&manual=1`, no input): lives went 3 -> 2 -> 1 -> 0 and the mode became `gameover` after about 56 s of game time; `start()` gave playing, 3 lives, 1 dog; `setState({score: 600})` + `step(1)` gave level 7 with 3 dogs; no console or page errors.

---

## M3 review fixes (G1 to G3) + M4: Pixel art, rendering and screens + M5 Developer tasks (T5.1 to T5.4)

**Status:** READY FOR REVIEW
**Target ACs:** M4: 6, 9, 14, 19 (visual), 25, 26, 27, 28, 29. M5 (Developer part): 4, 32, plus the tooling for 33 (the media itself is the Tester's, T5.5).

### Review fixes (docs/REVIEW.md, M2 fixes + M3)
| ID | Fix |
|---|---|
| G1 | `syncDogs` comment (`src/game.js`) and the `setState` JSDoc (`src/main.js`) now say dogs are never removed and to use `reset()` + `start()` to get back to fewer dogs. |
| G2 | `src/config.js` header: "scaled up by CONFIG.SCALE, see main.js". |
| G3 | M1, M2 and the M2-fixes + M3 entries are marked APPROVED. |
| G4 | Planner (not touched). |
| G5 | No change needed; the test still passes after the tuning. |

### M4: what was built
- **T4.1 `src/sprites.js`** (pure data, imported by Node tests): `SPRITES` = `cat`, `dog` (16x16), `fish`, `yarn` (12x12, same as the item box), `heart`, `heartEmpty` (7x6 HUD icons), `moon` (12x12), `grass`, `bush`, `fence` (16x16 tiles). Each is `{ palette, rows }` with `.` = transparent. `CAT_ROLES` names the cat's base / orange / black / outline chars for the calico test.
  - **Calico cat:** side view facing right; white base `#f6f2ea`, orange `#ec8a2e`, black `#18161c`, dark plum outline `#3d2a4f` (kept lighter than the black so the black patches still read against it), green eyes, pink nose. Large solid patches: orange ear + forehead + back saddle + hip, black ear + cheek + tail + shoulder + flank. Pixel counts: white 51, orange 24 (14.9% of opaque pixels), black 21 (13.0%), outline 62.
  - **Pixel font:** a 5-px-tall font for all text (A-Z, 0-9, space, `/ : . ! -`). Most glyphs are 3 px wide; M, N and W are 4-5 px wide because the 3-px versions were unreadable in the first screenshots. `textWidth()` / `glyphWidth()` handle the variable widths. This replaces `fillText`, so text is crisp too.
- **T4.2 `tests/unit/sprites.test.js`:** every required sprite exists; rows non-empty and equal length; every char in the palette and `.` never in it; valid `#rrggbb` colours; sizes (cat/dog/tiles 16x16, items 12x12); grass tile fully opaque; calico check (a) white / orange / black tones by colour value (not only by name) and outline != black, (b) white is the most common non-outline colour, (c) orange and black each >= 10%; font coverage, glyph shape and `textWidth`.
- **T4.3 `src/render.js`:** at start-up every sprite is rasterised once to an offscreen canvas (plus mirrored cat, dog and grass), and the whole garden (grass tiles with a fixed mirror pattern, a fence along the top edge of the play area, 7 bushes at fixed positions) is pre-rendered to one 320x240 canvas. Each frame: garden, items, dogs (mirrored when `vx < 0`), the cat (mirrored when `facing === 'left'`, hidden on every other 0.1 s slice while `invuln > 0`), then the HUD: `SCORE n` left, hearts (full for remaining lives, dim for lost ones), the moon in the middle, `LEVEL n` right. All positions are rounded; `imageSmoothingEnabled = false`; the only scaling is whole-number (`drawImage` at 3x/4x on the title, CSS 3x for the page).
- **T4.4 Screens:** title = night sky with stars and a 3x moon, "NIGHT PROWL" at 4x, the garden below a fence horizon, the calico at 4x, "ARROWS / WASD TO MOVE", a one-line goal, and "PRESS ENTER OR SPACE TO START". Game over = the frozen garden dimmed, "GAME OVER" at 4x, "FINAL SCORE n" (from `state.score`), the level reached, and "PRESS ENTER OR SPACE TO PLAY AGAIN".
- The sprites are the only art; the game still loads only `.html`, `.css` and `.js` (checked: 10 local requests, no others).

### M5 (Developer part)
- **T5.1 Tuning** (with a throwaway Node bot, not committed: greedy item collector with and without dog dodging, 200 seeds each):
  - **Fair opening (Reviewer's note):** a new dog's first heading is the direction to the cat turned 50-80 degrees to a random side (`DOG_AIM_OFFSET_MIN_DEG/MAX_DEG`), so it never runs straight at the cat. Unit test: an idle cat is never hit in the first 3 s of a round over 300 seeds (before: possible in about 1.2 s).
  - **Hitboxes:** contact uses boxes shrunk by `HIT_INSET = 2` px per side (12x12 vs 12x12). Movement, bounds, item pickup and spawn distances still use the full 16x16 boxes, so AC 13/16/24 are unchanged. Unit test: an overlap of 4 px (both insets) is not a hit, 5 px is.
  - **Speed:** `DOG_BASE_SPEED` 40 -> 45 (level 10: 93.6 px/s, just faster than the cat's 90), so late levels need dodging instead of outrunning.
  - Result with these values: a bot that only collects (no dodging) lasts median 36 s (p10 22 s, p90 55 s); a bot that dodges only very late (20 px) lasts median 82 s; an idle cat lasts median ~146 s. A typical human first round should land in the 30-90 s target. Item cap (3), points and the ramp formula are unchanged (they are fixed by the plan).
- **T5.2 `README.md`:** what the game is, Node 22+ requirement, how to run (`npm start`, Python fallback, why double-click does not work), controls, URL options, unit / E2E / media commands, the module layout, and links to `docs/PLAN.md`, `docs/DEV_LOG.md`, `docs/REVIEW.md`, `docs/TEST_REPORT.md`. It embeds `docs/media/title.png`, `docs/media/gameplay.png` and `docs/media/gameplay.gif`, which do not exist yet: the Tester creates them with `npm run media` (T5.5).
- **T5.3 `tools/capture-media.js` + `npm run media`,** devDependencies `gifenc` ^1.0.3 and `pngjs` ^7.0.0. The plan calls it a skeleton; it is a complete script so the Tester only has to run it. It starts `tools/serve.js` on its own port (8091), opens `/?seed=42&manual=1` in headless Chromium, drives the game only through `__nightProwl`, reads frames from the canvas at 320x240 (`toDataURL` -> pngjs) and scales them up nearest-neighbour. It writes `title.png`, `gameplay.png`, `gameover.png` (960x720) and `gameplay.gif` (640x480, 15 fps, 8 s). A small autopilot inside the script steers to the nearest item and away from close dogs. It exits with code 1 if no item was collected, the GIF is over 5 MB, or a screenshot is missing. Options: `--out <dir>`, `--seed <n>`, `--port <n>`. I ran it only with `--out` pointing at a scratch folder, not into `docs/media/`: about 7 s, GIF 1.9 MB, score 0 -> 95 during the GIF.
- **T5.4 Final pass:** no `console.log` or debug code in `src/`; `test-results/` deleted; DEV_LOG covers T1.1-T5.4.

### Files
- New: `src/sprites.js`, `tests/unit/sprites.test.js`, `tools/capture-media.js`, `README.md`
- Changed: `src/render.js` (rewritten from the placeholder), `src/game.js` (G1, first heading, hit inset), `src/config.js` (G2, `DOG_BASE_SPEED`, `DOG_AIM_OFFSET_*`, `HIT_INSET`), `src/main.js` (G1), `tests/unit/game.test.js` (sprites import check, "fair opening" tests), `package.json` / `package-lock.json` (`media` script, `gifenc`, `pngjs`), `docs/DEV_LOG.md` (G3 + this entry)

### How to run
```
npm start              # play at http://localhost:8080
npm test               # unit tests
npm run test:e2e       # Playwright smoke spec
npm run media          # Tester: writes docs/media/ (title.png, gameplay.png, gameover.png, gameplay.gif)
```

### Notes for review
- **Variable-width font:** M, N, W are wider than 3 px. This is my call for readability; the plan only asks for "a simple pixel font".
- **No walk frames:** the plan makes them optional; the cat has one standing frame, flipped by facing.
- **Fence and bushes are decoration:** they have no collision, and the cat and dogs walk over them. The plan lists them as garden details only.
- **Extra media file:** `capture-media.js` also writes `gameover.png`. AC 33 needs at least two screenshots, and the README embeds only title + gameplay.
- The `npm run media` result is for the Tester to judge (AC 33 needs collecting visible in the GIF); I checked it only against my scratch folder.

### Developer run results (not a substitute for the Tester)
- `npm test`: 100 tests, 15 suites, 100 pass, 0 fail.
- `npm run test:e2e`: 4 passed (Chromium). `test-results/` deleted.
- Headless Chromium by hand (not committed): no console or page errors; requests are only `/`, `/style.css` and the 8 `src/*.js` modules; `imageSmoothingEnabled === false`; the cat pixel switches between grass colour and white as `invuln` crosses a 0.1 s slice (blink); real keys move the cat and the sprite faces the last horizontal direction.

---

## M4/M5 review fixes (H1 to H5)

**Status:** READY FOR REVIEW
**Target ACs:** 6 (title reads "NIGHT PROWL"), 9 ("GAME OVER" readable), 16 (spawn area), 28 (garden look)

| ID | Fix |
|---|---|
| H1 | `src/sprites.js`: P is now `['###', '#.#', '###', '#..', '#..']` (closed bowl). New tests in `tests/unit/sprites.test.js`: no two glyphs are identical (space excluded); P's right-hand column in rows 0-2 is `###` and differs from F's. |
| H2 | O is a 4-wide rounded `['.##.', '#..#', '#..#', '#..#', '.##.']`; Q matches it (`['.##.', '#..#', '#..#', '#.#.', '.#.#']`). Test: O is 4 wide and differs from the digit 0. |
| H3 | R now has the same top as P (`['###', '#.#', '##.', '#.#', '#.#']`); covered by the P test. |
| H4 | New `CONFIG.FENCE_HEIGHT = 16`. `spawnItem` (random tries, grid fallback and corner fallback) uses `minY = PLAY_AREA.y + FENCE_HEIGHT`, so items always spawn below the fence rails. The cat, dogs and the play-area bounds are unchanged (AC 13 and AC 24 are not affected). New test: no item on the fence row over 200 seeds plus 300 refills. The F4 fallback test now puts its corner items below the fence. |
| H5 | `src/render.js` section comment: "5-px-tall pixel font, variable width". |
| H6 | No change (per the Reviewer). |
| H7 | Planner. |

**Files changed:** `src/sprites.js`, `src/config.js`, `src/game.js`, `src/render.js`, `tests/unit/sprites.test.js`, `tests/unit/game.test.js`, `docs/DEV_LOG.md`.

**Re-check of the title (H1):** a fresh canvas capture of the title screen (via `tools/capture-media.js --out <scratch folder>`, not `docs/media/`) reads "NIGHT PROWL" clearly at 4x. The P has a closed bowl and the R matches it. "GAME OVER" reads with a round O. In the gameplay capture, no item sits on the fence.

**Developer run results (not a substitute for the Tester):** `npm test` 104 pass, 0 fail; `npm run test:e2e` 4 passed; `test-results/` deleted. `npm run media` still finishes cleanly (GIF 1.9 MB, score 0 -> 105). `docs/media/` was not written; the Tester must re-run `npm run media` so the README title screenshot shows the fixed P.

---

## M6 (v2): Pace, twist framework, sprinter and 4th dog (T6.1 to T6.5)

**Status:** READY FOR REVIEW
**Target ACs:** 34, 35, 36, 37, 38, 39, 56 (M6 parts), 57 (banner glyphs); amended 20, 21, 22, 23. T6.6 (`tests/e2e/twists.spec.js`) is the Tester's.

### What was built
- **T6.1 `src/config.js`:** `LEVEL_POINTS: 75`; `{ level: 8, count: 4 }` in `DOG_COUNTS`; `TWISTS` (`SPRINTER 7`, `FOURTH_DOG 8`, `DARKNESS 9`, `VANISHING 10`, `GOLDEN 10`); `BANNER_TIME: 2.5`; `BANNERS` (the four exact texts); `SPRINTER` (`INTERVAL_MIN 4`, `INTERVAL_MAX 6`, `WARN_TIME 0.75`, `CHARGE_TIME 1.0`, `CHARGE_SPEED_MULT 1.6`).
- **T6.2 `src/game.js`:**
  - **New exports:** `twistsFor(level)`, `bannerFor(level)`, `scoreForLevel(level)` (= 75 x (level - 1)) and `setLevel(state, n)`. `createGame(seed, { startLevel })` takes an optional start level (invalid -> 1).
  - **New state fields:** `startLevel`, `banner`, `events`, plus `darkness: false`, `goldenFish: null`, `goldenTimer: null` (filled in M7). Items get `ttl: null` and dogs get `sprint: null`.
  - **`syncLevel`** (replaces `syncDogs`) runs every playing step after pickups. When the level rises it does four things:
    - adds one `levelup` event per update in which the level rose
    - sets the banner of the highest newly reached level that has one (so 6 -> 8 in one step shows the level 8 banner)
    - rescales dog speeds, skipping a warning or charging sprinter
    - adds dogs up to `dogCountFor(level)` and gives `dogs[0]` its sprint cycle from level 7 (it is removed again only if a test lowers the level)
  - **Banner:** counts down at the start of each playing step and becomes `null` after exactly 150 steps (2.5 s). Gameplay never pauses for it.
  - **Sprinter (`updateSprinter`):**
    - `roam` uses the normal dog movement for a seeded 4-6 s. The first roam is `max(interval, banner time left)`, so the first warning can never come before the level 7 banner ends (4 > 2.5 anyway).
    - `warn`: `vx = vy = 0`, the `sprinterWarn` event, exactly 45 steps (0.75 s).
    - `charge`: the direction to the cat's centre is frozen when the charge starts (`dirX/dirY`), at 1.6 x `dogSpeedFor(level)`, for up to 60 steps (1.0 s).
    - **Wall stop:** the charge ends early when the move is blocked by a wall, i.e. the position had to be clamped. Charging parallel along a wall does not count as touching it.
    - Back to `roam`: new random heading at the level speed, a new 4-6 s timer and a new turn timer.
    - Hits use the normal `checkHits`, so a warning or charging sprinter hits like any dog (AC 39).
  - **Events:** `update()` empties `state.events` first. It then adds `start` (from `startGame`), `fish` / `yarn` (one per item picked up), `hit`, `gameover`, `levelup` and `sprinterWarn`.
  - **Start level:** `startGame` with `startLevel N` gives level N, score 75(N-1), the right dog count (all edge spawns >= 64 px), the sprinter from 7, and the level's banner. It adds only `start`, no `levelup`.
- **T6.3 `src/main.js`:**
  - **`?level=N`:** only a plain integer 1-10 counts; anything else means 1. `reset()` keeps it.
  - **`setLevel(n)` hook:** works in playing mode only; it clears `events` first and applies the jump at once.
  - **`start()` hook:** now clears `events` first, so the snapshot shows `['start']` like a real Enter press.
  - **`getState()`:** adds `audio: { unlocked: false, muted: false, musicPlaying: false }` until M8. `banner`, `events`, `dogs[].sprint`, `items[].ttl`, `darkness`, `goldenFish` and `goldenTimer` come from the state.
- **T6.4 `src/sprites.js` + `src/render.js`:**
  - **`alert` sprite:** a 7x10 white bubble with a red "!".
  - **New glyph:** `,` (`:` and `!` already existed).
  - **Banner:** centred pixel-font text at 2x (1x if it would not fit) on a dark strip with gold rules, at the top of the garden, drawn after the HUD.
  - **"!" marker:** drawn above a warning sprinter, or below it if the dog is right under the HUD. While warning (speed 0) the sprinter faces the cat.
- **T6.5 Tests:**
  - **New `tests/unit/twists.test.js` (30 tests):**
    - level boundaries 74/75/674/675 and `scoreForLevel`
    - the 4th dog on an edge >= 64 px (100 seeds, varied cat positions)
    - `twistsFor` for every level, and its agreement with the dog table
    - exact banner texts, none for 2-6, 150-step lifetime, gameplay running under a banner, the higher banner when crossing two levels
    - every banner character has a glyph (AC 57)
    - sprint only on `dogs[0]` from 7; the first roam is 4-6 s and after the banner
    - full phase order and durations over 40 s for 5 seeds
    - warn: speed 0, no movement, one `sprinterWarn`
    - charge: direction, 1.6x speed, 1 s, back to roam at level speed
    - wall stop
    - hits during warn and during charge
    - a level-up during a charge
    - sprinter determinism
    - start levels 1-10, invalid start levels, restart with a start level
    - `setLevel` (playing only, invalid n ignored)
    - every event type, one `levelup` per level 2-10, and event-list determinism
  - **`sprites.test.js`:** requires `alert`.

### Changed expectations for the amended ACs (so the Reviewer can trace them)
- `tests/unit/game.test.js`:
  - `levelFor` table now uses 75-point boundaries (AC 21 -> 34).
  - `dogCountFor` gives 4 at levels 8-10 (AC 23 -> 35).
  - "level follows the score" uses new score/level pairs.
  - "dog count follows the level" uses `LEVEL_POINTS`.
  - The ramp-spawn test uses `5 * LEVEL_POINTS` for level 6.
  - The 6000-step dog test raises the score by `LEVEL_POINTS`, expects 4 dogs at the end, and skips the speed check for the sprinter while it warns or charges (amended AC 20/22).
  - The restart test expects 4 dogs at score 700.
  - The "third hit freezes everything" test now first checks `events === ['hit', 'gameover']`, then compares the frozen state without `events`, because `events` only holds the last update's events.
- `tests/e2e/gameplay.spec.js` (Tester's file, changed only where the amended ACs require it):
  - The ramp test uses `LEVEL_POINTS` (75) score points and 4 dogs from level 8, and skips the speed check for a warning or charging sprinter.
  - The level-10 run test expects 4 dogs, speed 0 for a warning sprinter and 1.6 x 93.6 for a charging one.
- `tests/e2e/smoke.spec.js`: new M6 hook checks:
  - the new `getState` fields and their M6 values
  - `?level=7` (score 450, 3 dogs, sprinter, banner)
  - `?level=` with 0, 11, abc, 7.5 and -2 falls back to level 1
  - `setLevel(8)` (score 525, 4 dogs, banner, `['levelup']`; ignored on the title)
- `README.md` line 3: "Every 100 points" -> 75, the 4th dog and the sprinter, so the README is not wrong in the meantime. The full v2 README section is T9.2.

### Decisions to review
- **One `levelup` per update:** the event fires once per update in which the level rose, not once per level crossed. In real play a single update can gain at most one level (at most 25 points per item at levels 1-9), so "each level 2-10 logs levelup exactly once" holds; a jump through `setLevel` gives one jingle, not nine.
- **No `levelup` at round start:** a `?level=N` round start shows that level's banner but adds no `levelup`; the round-start sound is `start`.
- **Charge wall stop:** "touches a wall" is implemented as "the charge move was blocked (clamped) by a wall".
- **Level-up mid-charge:** a level-up during a warn or charge does not change the sprinter's speed; the new speed applies when it roams again.
- **Facing:** the warning sprinter faces the cat (a render-only detail, because `vx = 0`).

### How to run
```
npm test
npm run test:e2e
npm start   # then http://localhost:8080/?level=7 (sprinter), ?level=8 (4 dogs)
```

### Developer run results (not a substitute for the Tester)
- `npm test`: 136 tests, 136 pass, 0 fail.
- `npm run test:e2e`: 50 passed (Chromium). `test-results/` deleted.
- Headless screenshots (scratchpad, not committed):
  - level 7 with the banner and a forced "!" warning
  - the first natural warning of a `?level=7` round (after 4.55 s, the banner already gone)
  - the level 8 banner with 4 dogs after `setLevel(8)`
  - No console errors.

---

## M6 review fixes (K1, K3, K4) + M7 (v2): Darkness, vanishing items, Golden Fish and win (T7.1 to T7.4)

**Status:** READY FOR REVIEW
**Target ACs:** 40, 41, 42, 43, 44, 45, 46, 47, 48, 57; amended 15, 16. T7.5 (`win.spec.js`, darkness checks in `twists.spec.js`) is the Tester's.

### Review fixes (docs/REVIEW.md, round 5)
| ID | Fix |
|---|---|
| K1 | The "level-up during a charge" test now sets up a charge from (40,120) towards a cat at (260,120), far from walls. It asserts `phase === 'charge'` both before and after `reach(s, 8)`, then checks the speed unconditionally. |
| K3 | The banner strip is now 50% opaque (was 85%), so dogs and the cat under it stay visible. The pixel-font drop shadow keeps the text readable; checked on grass and over the darkness in headless screenshots. |
| K4 | The `game.js` header lists the `win` mode (title -> playing -> gameover or win -> playing) and the M7 contents. |
| K2 | Planner. |

### What was built
- **T7.1 `src/config.js`:**
  - `DARKNESS` (`LEVEL 9`, `VISION_RADIUS 64`, `EDGE 4`, `ALPHA 0.92`)
  - `VANISH` (`LEVEL 10`, `ITEM_CAP 2`, `ITEM_TTL 4.0`, `BLINK_LAST 1.0`, `POINTS_MULT 2`)
  - `GOLDEN` (`SIZE 12`, `SPAWN_DELAY 2.0`, `SPAWN_MIN_DIST 96`, `SPAWN_TRIES 200`, `WANDER_SPEED 30`, `FLEE_RADIUS 80`, `FLEE_SPEED 72`, `JINK_MIN 0.6`, `JINK_MAX 1.2`, `JINK_DEG 45`, `POINTS 250`)
  - `TWISTS` keeps the switch-on levels; its comments point at these blocks.
- **T7.2 `src/game.js`:**
  - **`applyTwists(state, previous)`:** called after every level change and at round start.
    - sets `state.darkness`
    - entering level 10: gives the items on screen a fresh `ttl = 4.0` and starts `goldenTimer = 2.0`
    - only if a test lowers the level: switches these back off
  - **Vanishing items:** new export `itemCapFor(level)` (3, or 2 at level 10). `spawnItem` gives `ttl = 4.0` at level 10 and `null` below. `tickItems` counts lifetimes down, removes expired items and refills to the cap in the same update. With 3 items on screen at the switch, nothing respawns until fewer than 2 remain. Items collected at level 10 are worth x2 (fish 20, yarn 50).
  - **Golden Fish spawn:** new export `spawnGoldenFish(state)` picks a random spot in the play area at least 96 px from the cat's centre and not on a dog. If 200 random tries fail, a grid search picks the farthest valid spot.
  - **Golden Fish timer:** `tickGolden` spawns the fish exactly 120 steps (2.0 s) after level 10 begins, then sets `goldenTimer` back to `null`.
  - **Golden Fish movement (`moveGoldenFish`):**
    - `flee` when the cat's centre is within 80 px: directly away from the cat, turned by `jink` (±45°), at 72 px/s
    - `wander` otherwise: along `heading`, at 30 px/s
    - `jink` and `heading` are re-rolled every 0.6-1.2 s (seeded)
    - **Walls:** blocked on one axis, it slides along that wall at full speed, in the direction it already had along the wall (away from the cat if it had none). Blocked on both axes (heading into a corner), it moves only as far as the walls allow, so it stops in the corner itself.
    - The fish has two extra state fields, `jink` and `heading`.
  - **Catch (`catchGoldenFish`):** the cat's full 16x16 box overlapping the fish gives +250, `mode = 'win'` and the `win` event. `update()` returns right away, so no dog hit is checked in that frame.
  - **Update order:** time / invuln / banner / golden timer -> movement (cat, dogs, fish) -> item expiry -> pickups -> catch -> `syncLevel` -> dog hits.
  - **Escape on a hit:** a hit that leaves at least one life respawns the fish at once under the spawn rule. The last life is game over, never a win.
  - **Win mode:** `win` behaves like `gameover`; only Enter/Space does anything, and it restarts the round the same way.
  - New export `formatTime(seconds)` gives `m:ss`. It lives in `game.js` so it can be unit tested in Node.
- **T7.3 `src/render.js` + `src/sprites.js`:**
  - **Darkness:** a reused offscreen layer covers the play area with `#000` at 92%. Inside it is a clear circle of radius 60 plus a half-dark ring out to 64 px (a stepped pixel edge), drawn with `destination-out`. It is drawn after the world. The Golden Fish, HUD, banner and "!" markers are drawn after it, at full brightness.
  - **Items:** an item blinks during its last 1.0 s (hidden on every other 0.1 s slice).
  - **Golden Fish:** `goldenFish` / `goldenFishShine` sprites (same shape as the fish, gold palettes) alternate every 0.15 s of game time for a shimmer, with a soft glow and pre-rendered left-facing copies.
  - **Win screen:** "YOU WIN!" at 4x, a 3x Golden Fish, "FINAL SCORE n" at 2x, "LIVES LEFT n    TIME m:ss", and the restart prompt, over a 75% dimmed play area.
  - **Title additions:** "ARROWS / WASD TO MOVE    M: SOUND" and "CATCH THE GOLDEN FISH AT LEVEL 10" (gold).
- `src/main.js`: the `start()` hook also restarts from `win`.
- **T7.4 tests:**
  - **New `tests/unit/golden.test.js` (24 tests):**
    - darkness flag at every level; a level 9 run is identical with darkness forced off (AC 40-41, logic side)
    - vanishing items (AC 42): cap and ttl below/at level 10, fresh ttl on entering, exactly 240 steps of life, replacement in the same update, x2 points
    - Golden Fish spawn (AC 43): never below level 10 and no win there; appears at step 120 over 100 seeds; spawn rules over 200 seeds x 5 cat spots; countdown for `?level=10`
    - Golden Fish movement (AC 44): wander 30 / flee 72 with the ±45° jink, jink re-roll gaps, inside / ≤ 72 px/s / sliding over 8 greedy chases, stop in a corner
    - catch and win (AC 45, 47): +250, frozen state; catch beats a same-frame hit; restart from `win`; `formatTime`; glyph coverage
    - escape on a hit (AC 46): 50 seeds; last life gives game over
    - determinism (AC 48): two shielded greedy runs from level 1 to a win with identical sprinter phases, ttl values, fish positions, events and score
  - **Updated:** `sprites.test.js` requires and size-checks the golden sprites.
  - **Updated:** `game.test.js` "a new item spawns after collecting" now does 36 pickups (ending at level 9) instead of 300, because level 10 changes the cap and points (amended AC 15/16).
  - **E2E in `tests/e2e/smoke.spec.js`:**
    - level 9 darkness pixel check: far pixel ≤ 24 per channel, near pixel within ±8 of the level-8 render, HUD pixel unchanged (AC 40-41)
    - a hook-driven level 9 run equals `update()` in Node, by importing `src/game.js` into the spec (AC 41)
    - level 10: 2 items with ttl 4, the blink pixel, the fish at step 120 (AC 42-43)
    - catch -> win (+250, `['win']`, frozen), then `start()` restarts (AC 45, 47)

### Decisions to review
- **Item expiry order:** expiry is checked before pickups in the same update, so a fresh replacement keeps its full 4.0 s (240 steps). An item reaching 0 on the frame the cat touches it is gone, not collected.
- **Golden timer order:** the countdown and spawn happen before movement in that update. The spawn distance is therefore checked against the cat's position at the start of the step; the cat moves at most 1.5 px in that step.
- **Respawn on the last life:** a hit that ends the game does not respawn the fish; the fish stays where it was on the game-over screen.
- **Win screen:** dimmed to 75% (game over uses 60%) because the 3x fish sits over the play area.
- **Pace measurement:** for information only; AC 59 and tuning are M9. With the plan values, the shielded greedy bot (scratch script, not committed) reaches level 10 in 39-56 s and wins at 43-61 s of game time (seeds 42, 1, 2, 3, 4), inside the AC 59 bounds. The chase itself took only 4-5 s for the bot, which never misses. Human difficulty is T9.1.

### Files changed
- New: `tests/unit/golden.test.js`
- Changed: `src/config.js`, `src/game.js`, `src/render.js`, `src/sprites.js`, `src/main.js`, `tests/unit/twists.test.js` (K1), `tests/unit/game.test.js`, `tests/unit/sprites.test.js`, `tests/e2e/smoke.spec.js`, `docs/DEV_LOG.md`

### How to run
```
npm test
npm run test:e2e
npm start   # then http://localhost:8080/?level=9 (darkness) or ?level=10 (finale)
```

### Developer run results (not a substitute for the Tester)
- `npm test`: 164 tests, 164 pass, 0 fail.
- `npm run test:e2e`: 54 passed (Chromium). `test-results/` deleted.
- Headless check on a temporary server on port 8095, started and stopped by its own PID: the title, the level 10 banner over the darkness, the Golden Fish, and the win screen with score 925, lives 3, time 0:02. No console errors.

---

## M8 — Sound and music (v2) — READY FOR REVIEW

Note: M7 was not reviewed, by the user's decision (to save tokens). This entry covers M8 only.

**Built**
- `src/sounds.js` (pure data):
  - SOUNDS recipes: meow, hiss, purr, blip, sparkle, woof, levelup, alert, gameover, fanfare.
  - The meow is a sawtooth glide 450->800->430 Hz over 0.38 s through a 1500 Hz lowpass.
  - The hiss is 0.42 s of highpassed noise.
  - The purr is a 0.3 s rising meow followed by a 0.9 s 55 Hz rumble pulsed at 25 Hz.
  - EVENT_SOUNDS follows the PLAN table. A hit plays woof and then hiss (+0.12 s). A win plays fanfare and then purr (+0.85 s).
  - MUSIC: 84 BPM, 8 bars, a triangle bass and a quiet square melody. MUSIC_GAIN 0.18 and SFX_GAIN 0.5.
- `src/audio.js`:
  - `createAudio({createContext, setInterval?, clearInterval?})` provides unlock, play, handleEvent, toggleMute, startMusic/stopMusic, status, getLog/clearLog and masterGain.
  - Music uses lookahead scheduling: notes are queued 0.3 s ahead of currentTime on a 100 ms timer, and the loop wraps without a gap.
  - The log keeps 200 entries of `{sound, event, t, audible}`.
  - If the context is missing or throws, the module falls back silently.
  - It touches no globals at import.
- `src/input.js`: M gives an edge-triggered `mute` plus an `onMute` callback, so mute works on every screen.
- `src/main.js`:
  - A capture-phase, once-only keydown listener unlocks audio before input.js sees the key, so the first Enter gives an audible meow.
  - `afterUpdate()` passes `state.events` to audio after every loop step and after hook start/step/setLevel.
  - Music plays in title and playing modes and stops on gameover and win.
  - Hook additions: `audioLog()` and `clearAudioLog()`. `getState().audio` now reports the real status.
- `src/sprites.js` and `src/render.js`:
  - New speakerOn and speakerOff 8x7 icons at the right end of the HUD. LEVEL text moved left to make room.
  - `draw(state, ctx, {muted})`.

**Tests**
- New files:
  - `tests/unit/helpers/fake-audio.js`
  - `tests/unit/sounds.test.js` (5 tests)
  - `tests/unit/audio.test.js` (10 tests)
- Added tests:
  - M key test in input.test.js.
  - speakerOn/speakerOff in the sprites list.
  - sounds/audio in the pure-module import check.
  - 2 audio smoke tests in `tests/e2e/smoke.spec.js`.
- Changed a Tester test: `gameplay.spec.js` AC 31 freeze test now compares state without the `audio` field. In manual mode the first keydown unlocks audio by design, but the game state still stays frozen.
- Results: `npm test` passed 184/184 and `npm run test:e2e` passed 56/56. Both were run by me and are not a Tester sign-off. test-results/ was removed.

**Run**
- `npm start`, open http://localhost:8080, then press any key and Enter.
- M toggles mute.

**Acceptance criteria targeted:** AC 49-55. T8.6 (`audio.spec.js`) belongs to the Tester.
