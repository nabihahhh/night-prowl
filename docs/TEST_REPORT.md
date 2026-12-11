# Night Prowl: Test Report

Owner: Tester. Final QA round (M5, task T5.5) against `docs/PLAN.md` revision 2.

| | |
|---|---|
| **Build tested** | `night-prowl` 0.1.0 (`package.json`), working tree after the "M4/M5 review fixes (H1 to H5)" DEV_LOG entry |
| **Review status** | M1-M5 Developer tasks all **APPROVED** in `docs/REVIEW.md` (last entry: M4/M5 fixes, APPROVED) |
| **Date** | 2026-12-10 |
| **Environment** | Windows 11, Node v22.20.0, `@playwright/test` 1.65 with Chromium (headless), plus Microsoft Edge 158 (`channel: msedge`) for a cross-browser smoke |
| **Overall verdict** | **READY** |

## 1. Summary of runs

| Command | Result |
|---|---|
| `npm test` | **104 tests, 16 suites: 104 pass, 0 fail** (about 0.3 s) |
| `npm run test:e2e` | **42 passed, 0 failed** (4 in `smoke.spec.js` + 38 in the new `gameplay.spec.js`), about 30 s |
| `npx playwright test --repeat-each=2` (flakiness check, run twice) | 84 passed / 84 passed |
| `npm run media` | Exit 0. Wrote `title.png`, `gameplay.png`, `gameover.png` (960x720) and `gameplay.gif` (640x480, 120 frames, 8.4 s, 1,932,222 bytes = 1.84 MB, score 0 -> 105 during the GIF) |
| `npm start` smoke (Chromium and Edge, real loop, real keys) | Page loads, 10 requests, all `200`, all same-origin `.html/.css/.js` with correct MIME types, 0 console errors/warnings, 0 page errors, cat moves with ArrowRight |

New test file: `tests/e2e/gameplay.spec.js` (38 tests). It covers Reviewer finding **F8** (AC 31 `?manual=1` freeze and AC 11 real-key movement). Every test that uses `step()` releases its held keys first, as PLAN section 6 requires.

## 2. Smoke test

| Check | Expected | Actual | Result |
|---|---|---|---|
| `npm start` | Server on :8080 | Prints `Night Prowl running at http://localhost:8080`; `/` returns 200 `text/html` | PASS |
| Page load (Chromium, Edge) | No console errors, no 404s | 0 errors, 0 warnings, every response 200 | PASS |
| Requests | Only local `.html/.css/.js`, no images | `index.html`, `style.css`, 8 `src/*.js` modules. No image request (favicon is a `data:` URI) | PASS |
| Image files in repo | Only `docs/media/` | `find` outside `node_modules/`: only the 4 files in `docs/media/` | PASS |
| Core loop usable | Title -> play -> move | Enter starts the round, the cat moves, dogs roam, items are collected | PASS |
| Server path traversal | Refused | `/..%2f..%2fWindows/win.ini` -> 403; missing file -> 404 | PASS |

## 3. Acceptance criteria

"Unit" = `npm test`, "E2E" = `gameplay.spec.js` / `smoke.spec.js`, "Visual" = I looked at the PNG with my own eyes.

| AC | Test case | Steps | Expected | Actual | Result |
|---|---|---|---|---|---|
| 1 | Serve with `npm start` | `npm start`, open :8080 | Game served, no install/build | Served and playable (Chromium, Edge). Python fallback **not run**: the permission system denied starting `py -m http.server` in this session | PASS (Node server); Python fallback NOT TESTED |
| 2 | Unit tests | `npm test` | All pass, no packages | 104/104 pass; Node built-in runner only | PASS |
| 3 | E2E tests | `npm run test:e2e` | Server auto-starts, all specs pass | 42/42 pass, `webServer` started `tools/serve.js` itself | PASS |
| 4 | Clean console, local requests only | E2E listens to `console`, `pageerror`, `request`, `response`; manual smoke in Chromium + Edge | 0 errors, same-origin only | 0 errors, 0 4xx/5xx, all same-origin `.html/.css/.js`. Firefox not installed for Playwright, so not checked | PASS (Chromium, Edge) |
| 5 | Pure modules import in Node | `node -e "import('./src/X.js')"` for config, rng, collision, game, sprites | No errors | All 5 import cleanly; unit tests also import them | PASS |
| 6 | Title screen | Load page; view `title.png` | `title` mode; name, controls, prompt | `mode: 'title'`. Screenshot reads **"NIGHT PROWL"** (the P is fixed), "ARROWS / WASD TO MOVE", "PRESS ENTER OR SPACE TO START" | PASS |
| 7 | Start round | Real Enter (and real Space) on title, `step(1)` | playing, 0 / 3 / 1, exactly 1 dog | `[0, 3, 1]`, 1 dog, 3 items, for both keys | PASS |
| 8 | Game over freezes world | Lives 1, dog on cat, `step(1)`, then `step(120, {left, up})` | `gameover`; nothing moves | Mode `gameover`, lives 0; player, dogs, items, score and time identical after 120 steps | PASS |
| 9 | Game-over screen | View `gameover.png` | "GAME OVER", final score = `state.score`, restart prompt | "GAME OVER" reads cleanly, "FINAL SCORE 105" equals the HUD score 105, "PRESS ENTER OR SPACE TO PLAY AGAIN" | PASS |
| 10 | Restart | Real Enter / Space on game over | Score 0, lives 3, level 1, 1 dog, start position, items reset | All true; player at (152, 120); invuln 0; a new item set | PASS |
| 11 | Real-key movement (F8) | `keyboard.down` for each of Arrow Up/Down/Left/Right and W/A/S/D, `step(20)`, release | Moves in that direction only, stops on release | All 8 keys move > 20 px in the right direction, no drift on the other axis, no movement after release. Also checked in the live (non-manual) loop | PASS |
| 12 | Diagonal normalized | 30 steps right vs 30 steps up-left | Within 1% | Equal distances (45 px both), 0% difference | PASS |
| 13 | Bounds | 400 steps into each corner and edge | Inside play area, below HUD | Always inside `PLAY_AREA`, y >= 16 | PASS |
| 14 | Facing | Move left, then up, then right | Faces last horizontal direction; sprite flips | `facing` left -> stays left on up -> right; the 16x16 canvas region differs between facings | PASS |
| 15 | Scoring | Place a fish / yarn next to the cat, step into it | +10 / +25, item removed | Score exactly 10 / 25, item gone | PASS |
| 16 | Item cap, no spawn on cat | 40 collections in a row | Always 3 items, none overlapping the cat | 3 items every time, none overlap the cat, all below the fence row | PASS |
| 17 | Determinism | Same seed and 600 scripted steps in two separate browser contexts; a different seed | Identical; different seed differs | Full snapshots identical; seed 1235 differs from 1234 | PASS |
| 18 | Hit costs 1 life (inset boxes) | Dog on cat -> step; dog overlapping only 3 px of the full box | -1 life; graze ignored | Lives 3 -> 2; the 3 px graze costs no life (inset `HIT_INSET` = 2) | PASS |
| 19 | 1.5 s invulnerability + blink | Keep a dog glued to the cat every step | Next hit after 90 steps (+-1); cat blinks | Second hit on step 91 after the first (exactly 90 steps of protection); the cat's canvas region alternates between at least 2 states | PASS |
| 20 | Dogs inside and moving | Level 10, 3 dogs, 3000 steps | Inside play area, speed > 0 | Always inside; speed 93.6 px/s every sample | PASS |
| 21 | Level formula and HUD | `setState` scores 0..99999, step | `1 + floor(score/100)`, max 10 | Correct for all 15 scores; capped at 10; HUD level region redraws | PASS |
| 22 | Dog speed rises | Same sweep | Strictly faster per level; all dogs at current speed | Every dog at `dogSpeedFor(level)` (to 6 decimals); unit tests check strict increase 2..10 | PASS |
| 23 | Dog count | Same sweep | 1 / 2 / 3 at levels 1-2 / 3-5 / 6-10 | Exactly as expected | PASS |
| 24 | Safe spawning | Round start (15 restarts) and every ramp spawn | >= 64 px; ramp dogs on an edge | Round start >= 64 px; every ramp dog exactly on an edge (x = 0/304 or y = 16/224) and >= 64 px away | PASS |
| 25 | Calico cat | Unit tests (a-c); look at `title.png` and `gameplay.png` (d) | White base, orange + black patches | Unit checks pass. **Visually the cat is clearly a calico**: white body with an orange patch on the head and back and black patches on the side and ear, dark outline | PASS |
| 26 | Sprites in code, no images loaded | Read `src/sprites.js`; request log; file scan | No image loads; images only in `docs/media/` | No image requests; only `docs/media/*` image files | PASS |
| 27 | Crisp pixels | E2E reads the context and computed CSS | Smoothing false, whole-number scale, pixelated | `imageSmoothingEnabled === false`, `image-rendering: pixelated`, 960 px = 3 x 320 | PASS |
| 28 | Night look | Screenshots | Dark blue/purple, moon, garden | Dark navy background, moon (title and HUD), grass, bushes, fence, stars | PASS |
| 29 | HUD matches state | E2E region checks + `gameplay.png` | Score, hearts, level from state | Score, hearts and level regions redraw when state changes; screenshot shows "SCORE 70", 3 hearts, "LEVEL 1" | PASS |
| 30 | Hook API | Call every method | Methods exist, return snapshots, `reset(seed)` reseeds, `setState` ignores seed | All return the `getState()` shape; `reset(77)` -> seed 77; `reset()` -> URL seed 42; config frozen; reset+start equals a fresh load | PASS |
| 31 | `?manual=1` freeze, `?seed=N` (F8) | Wait 0.7 s on title and 1 s while playing **with ArrowRight held**, no `step()` | No state change; seed = N | Snapshot and full canvas unchanged; one `step()` then advances time by 1/60 and picks up the held key. Without `manual`, the loop runs by itself. `?seed=1234` -> `state.seed` 1234 | PASS |
| 32 | README content | Read `README.md` | What, Node version, run, tests, doc links | All present; all 4 doc links resolve now that this report exists | PASS |
| 33 | README media | `npm run media`; check files, sizes, links; view images | 2+ screenshots + GIF <= 10 s, <= 5 MB, shows collecting | 3 PNGs + GIF in `docs/media/`; GIF 8.4 s, 1.84 MB, score 0 -> 105 during it. All 3 README image links resolve | PASS |

**31 of 33 ACs fully PASS; AC 1 and AC 4 PASS for everything that could be run, with two sub-checks not executed (Python fallback, Firefox).** Neither gap is a failure of the build.

## 4. Scenarios

| Scenario | Covered by | Result |
|---|---|---|
| S1 First play | Smoke run with `npm start`; AC 6, 7, 11, 13, 15 tests | PASS |
| S2 Taking a hit | AC 18, 19 tests (glued-dog test, blink check, inset graze) | PASS |
| S3 Difficulty ramp | Ramp sweep over 15 scores; level-10 soak with 3 dogs | PASS |
| S4 Game over and restart | Game-over freeze + real Enter/Space restart; 15 repeated cycles; a natural game over with live dogs and an idle cat | PASS |
| S5 Automated test run | `npm test`, `npm run test:e2e`, `npm run media` | PASS |

## 5. Edge cases

| Test case | Steps | Expected | Actual | Result |
|---|---|---|---|---|
| Opposite keys | Hold Left+Right, then add Up; hold W+S | No horizontal drift, facing unchanged; Up moves at full straight speed; W+S cancel | As expected (30 px in 20 steps = 90 px/s) | PASS |
| Same direction on two keys | Hold A + ArrowLeft, release A | Keeps moving left | Keeps moving | PASS |
| Window blur | Hold ArrowRight, fire `blur` | Keys released, no stuck movement | No movement after blur | PASS |
| Rapid key mashing | 300 random presses/holds of all 10 game keys, interleaved with steps | No errors, in bounds | 0 errors, cat in bounds | PASS |
| Rapid Enter on title | 5 Enter presses, then 1 step | One round starts | One round, score 0 | PASS |
| Enter/Space mid-round | Press both during play | No restart | Score kept | PASS |
| Restart repeatedly | 15 game-over -> Enter/Space cycles at various scores | Fresh round each time | Fresh every time, dog >= 64 px away, 0 page errors | PASS |
| Play to game over | Idle cat, live dogs | Reaches `gameover` | Reaches `gameover` with lives 0 | PASS |
| High levels | `setState` score 1000 / 5000 / 99999 | Level 10, 3 dogs, 93.6 px/s, no errors | As expected | PASS |
| Page scroll | 800x500 window (page is scrollable), press arrows and Space | Page does not scroll | `scrollX/Y` stay 0 | PASS |
| Focus | Keys go to `window` listeners | Works without clicking the canvas | All key tests pass with no click on the canvas | PASS |
| Flakiness | Full E2E suite x4 | All pass each time | 168/168 | PASS |
| Small window (see bug B1) | Window shorter than about 730 px | Whole play area visible | The fixed 960x720 canvas overflows; the bottom rows are off screen and arrow keys cannot scroll to them | FAIL (minor, out of v1 scope) |

## 6. Bugs found

| ID | Severity | Title | Steps to reproduce | Expected | Actual |
|---|---|---|---|---|---|
| B1 | Minor | The canvas does not fit short browser windows | 1. Open the game in a window whose viewport is shorter than about 730 px (e.g. a 1366x768 laptop, where the viewport is about 650 px tall). 2. Start a round and move the cat to the bottom of the garden. | The whole 320x240 scene is visible, or the scale drops to a smaller whole number. | The canvas is always 960x720 (`CONFIG.SCALE` = 3). The bottom of the play area is cut off, and because arrows/Space call `preventDefault` (correctly, per the plan), the player can only scroll with the mouse. The plan does not require responsive scaling, so this does **not** block v1; the e2e test "arrow keys and Space do not scroll the page in a small window" confirms the overflow. Suggested follow-up: choose the largest whole-number scale that fits the viewport (2x at 640x480). |

No critical or major bugs were found. No AC fails.

### Not tested (environment limits, not failures)
- **Python fallback** (`python -m http.server 8080`, part of AC 1): starting the Python server was blocked by the permission system in this session. Recommend a one-time manual check. Note for whoever runs it: on some Windows machines Python's `mimetypes` reads `.js` from the registry as `text/plain`, which would stop ES modules from loading.
- **Firefox** (part of AC 4): Playwright's Firefox is not installed here. Chromium and Edge are clean.

## 7. Media check (AC 33, T5.5)

Produced by `npm run media` (seed 42) into `docs/media/`. I viewed each image:

| File | Size | Check | Result |
|---|---|---|---|
| `title.png` | 960x720, 35 KB | Title reads **"NIGHT PROWL"** (not "FROWL"); a large calico cat; controls and start prompt readable | PASS |
| `gameplay.png` | 960x720, 41 KB | Calico cat (white with orange and black patches), a dog, 2 yarn balls and a fish on screen; **no item on the fence**; HUD "SCORE 70", 3 hearts, "LEVEL 1" | PASS |
| `gameover.png` | 960x720, 44 KB | **"GAME OVER"** readable (rounded O), "FINAL SCORE 105", "LEVEL 2", restart prompt; empty hearts in the HUD | PASS |
| `gameplay.gif` | 640x480, 120 frames, 8.4 s, 1.84 MB | <= 10 s, <= 5 MB, score goes 0 -> 105 (several items collected) | PASS |

README links checked: `docs/media/title.png`, `docs/media/gameplay.png`, `docs/media/gameplay.gif`, `docs/PLAN.md`, `docs/DEV_LOG.md`, `docs/REVIEW.md`, `docs/TEST_REPORT.md` all exist.

## 8. Verdict

**READY.** All 33 acceptance criteria and all 5 scenarios pass in what could be run (104 unit + 42 E2E tests, 0 failures, no flakes across 4 repeats). The one bug (B1, small windows) is minor and outside the v1 scope. Two sub-checks (Python fallback, Firefox) were not run because of the environment, and are listed above for a manual follow-up.

### Housekeeping
- `test-results/` was deleted after the runs. All servers I started (`npm start`, the Playwright `webServer`, the media script's server) were stopped; ports 8080, 8091 and 8096 have no listeners.
