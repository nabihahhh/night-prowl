# Night Prowl: Review Log

One entry per milestone. The newest entry is at the bottom.

---

## Review: M1 + M2 (DEV_LOG entries "M1: Scaffold and loop" and "M2: Core logic, player, items, test harness")

**Date:** 2026-12-10
**Reviewer verdict: APPROVED**

No blocker or major findings. All findings below are minor. The Developer may fix them now or in a later milestone; each must be fixed or explicitly waived before M5 (final pass).

### What I checked
- Read `docs/PLAN.md` (rev 2) and the M1 and M2 entries in `docs/DEV_LOG.md`.
- Read all changed files: `package.json`, `playwright.config.js`, `tools/serve.js`, `index.html`, `style.css`, `src/config.js`, `src/rng.js`, `src/collision.js`, `src/game.js`, `src/input.js`, `src/render.js`, `src/main.js`, `tests/unit/rng.test.js`, `tests/unit/collision.test.js`, `tests/unit/game.test.js`, `tests/e2e/smoke.spec.js`.
- Ran `npm test` myself: 39 tests, 5 suites, 39 pass, 0 fail (Node 22, Windows 11).
- Ran `npm run test:e2e` myself: 1 spec, 1 passed (Chromium, headless). The `NO_COLOR`/`FORCE_COLOR` warning on stderr is from the environment, not the project.
- Ad-hoc headless Chromium script against `tools/serve.js` (PORT=8099), not committed:
  - `?manual=1`: state identical before and after waiting 400 ms (AC 31).
  - Real `Space` press does nothing until `step()`; after `step(1)` mode is `playing`, 3 items (AC 7 partial, AC 31).
  - Real W/A/S/D and all four arrow keys + `step(10)` each move the cat 15 px in the right direction; `facing` follows the last horizontal key (AC 11, AC 14 logic).
  - `setState({mode:'gameover'})` + `start()` gives score 0, lives 3, level 1, 3 items (AC 10 partial).
  - Same seed + same scripted input through the hook gives identical snapshots (AC 17 partial).
  - `imageSmoothingEnabled === false`, `scrollY === 0` after arrow keys (AC 27, T2.3).
  - Without `?manual=1`, the rAF loop runs and real held keys move the cat.
  - No console errors or page errors.

### Acceptance criteria status for M1 + M2
| AC | Status |
|---|---|
| 1 | Met (`npm start` serves on 8080; no install needed to play). Python fallback not checked by me; Tester to verify. |
| 2 | Met. |
| 3 | Met. |
| 4 | Met in Chromium (smoke spec). Firefox/Edge are manual checks for the Tester. |
| 5 | Met for config, rng, collision, game. `sprites.js` is M4. |
| 6 | Met (title mode on load; placeholder title shows name, controls, prompt). |
| 7 | Met except "exactly 1 dog": **DEFERRED TO M3** (dogs are scheduled for T3.1). `startGame` sets `dogs = []` for now. |
| 11, 12, 13 | Met (unit + my real-key check). |
| 14 | Logic met (`facing`). Sprite flip is M4. |
| 15, 16 | Met. |
| 17 | Met for items, player and score. Dog positions: **DEFERRED TO M3**. |
| 27 | Met (`imageSmoothingEnabled = false`, 320x240 -> 960x720 = 3x, `image-rendering: pixelated`). |
| 30 | Met. |
| 31 | Met (verified by my ad-hoc check; the smoke spec only checks the seed. Tester should add an E2E check for the manual freeze). |

**Tracking for M3 (must not be lost):** AC 7 "exactly 1 dog" and the dog-position part of AC 17 must be implemented and tested in M3. The M3 review will check them, and the M3 tests must add: 1 dog at round start (unit + E2E) and identical dog positions for the same seed and inputs.

### Rulings on the additions flagged in the DEV_LOG ("Decisions / deviations to review")
1. **`step()` also merges the live keyboard (`src/main.js:88-94`, `mergeInput` at `src/main.js:30-38`): ACCEPT.** It is the only practical way to do real-key E2E checks for AC 11 under `?manual=1`, and with no keys held it is exactly "advance N steps with the given input". Conditions: (a) the Tester must release every key (`keyboard.up`) before steps that are meant to be input-only, otherwise results are not deterministic; (b) the Planner should mention this behaviour in the hook description in PLAN section 6 so the plan and code agree. Note one side effect: a real Enter/Space pressed while in manual mode stays pending and is consumed by the next `step()`; that is consistent with edge-triggered start and is fine.
2. **Hook methods return the new snapshot: ACCEPT.** The plan does not specify return values; returning the snapshot is harmless and saves round-trips.
3. **`state.seed` extra field: ACCEPT.** JSON-safe and useful for bug reports. See minor finding F5 about `setState` desyncing it.
4. **Player hitbox 16x16, item hitbox 12x12: ACCEPT** for now. Tuning belongs to T5.1.

Other small additions not flagged but noticed, all ACCEPTED as low-risk robustness: `PORT` env override, `Cache-Control: no-cache`, 403 on path traversal (`tools/serve.js`); `NumpadEnter` as a start key, ignoring key auto-repeat, clearing held keys on `blur` (`src/input.js`); `MAX_FRAME_TIME` frame cap (`src/config.js:30`); empty `data:` favicon to avoid a 404 console error (`index.html:8`); deep-frozen `CONFIG`.

### Findings
| # | File:line | Severity | Finding | What to fix |
|---|---|---|---|---|
| F1 | `src/input.js:36-40` | minor | Releasing one of two keys bound to the same direction stops movement even though the other is still held. Reproduced: hold `KeyA` + `ArrowLeft`, release `KeyA`, `step(5)` gives dx = 0. | Track held keys per `code` (e.g. a `Set` of pressed codes) and derive `up/down/left/right` from it, or count presses per direction. |
| F2 | `src/input.js:58-61` | minor | `held()` is never called anywhere (dead code). `dispose()` is also unused but is a reasonable public API. | Remove `held()` (and its mention in the JSDoc at line 22), or use it. |
| F3 | `src/config.js:20`, `style.css:21-22` | minor | `CONFIG.SCALE` is unused; the 3x scale is hard-coded as 960x720 in CSS, so the two can drift. | Either remove `SCALE` or add a comment in both places that they must match (or set the canvas CSS size from `CONFIG.SCALE` in `main.js`). |
| F4 | `src/game.js:90-102` | minor | The fallback position (farthest corner) does not check other items, so in the (practically unreachable) fallback two items can stack. AC 16 is still met because the player is never overlapped. | Acceptable as is; optionally note in the comment that the fallback may overlap another item. |
| F5 | `src/main.js:96-101` | minor | `setState({ seed: N })` changes the reported `state.seed` without reseeding the RNG, so `getState().seed` can then lie about the running sequence. | Ignore `seed` in the patch like `rng`, or document that `reset(seed)` is the only way to change the seed. |
| F6 | project root | minor | No `.gitignore`. `node_modules/` and Playwright output (`test-results/`, `playwright-report/`) would be committed in a portfolio repo. | Add a `.gitignore` with `node_modules/`, `test-results/`, `playwright-report/`. |
| F7 | `tools/serve.js:30-31` | minor (informational) | The server exposes the whole project root (including `node_modules/` and `.claude/`). Fine for a localhost dev server; no change required. | None required; optionally restrict to the files the game needs. |
| F8 | `tests/e2e/smoke.spec.js` | minor (for the Tester) | E2E does not yet cover AC 31's manual freeze or AC 11 real-key movement. Expected: the plan assigns the extended E2E suite to the Tester. | Tester adds these checks in `tests/e2e/gameplay.spec.js`. |

### Housekeeping
- My `npm run test:e2e` run created `test-results/`; I deleted it after the review.

---

## Review: M2 fixes (F1-F6) + M3 (DEV_LOG entry "M2 review fixes (F1 to F6) + M3: Dogs, lives, difficulty, game over")

**Date:** 2026-12-10
**Reviewer verdict: APPROVED**

No blocker or major findings. The new findings (G1-G5) are all minor.

### What I checked
- Re-read `docs/PLAN.md`. The Planner's updates are in place: the `step()` live-keyboard note is in section 6, and the AC 7/17 sequencing note and the "M3 (AC 7-dog part, 8, 9-logic, 10, 17-dog part, 18-24)" heading are in section 8.
- Read the new DEV_LOG entry and all changed files: `.gitignore`, `src/config.js`, `src/collision.js`, `src/game.js`, `src/input.js`, `src/main.js`, `src/render.js`, `style.css`, `tests/unit/game.test.js`, `tests/unit/input.test.js`, `tests/e2e/smoke.spec.js`.
- Ran `npm test` myself: 68 tests, 11 suites, 68 pass, 0 fail.
- Ran `npm run test:e2e` myself: 4 passed (Chromium, headless).
- Ran my own Node fuzz script (not committed) over 300 seeds x 20,000 steps with random input, auto-restart on game over and periodic score bumps. It covered 1,697 game overs and reached level 10. It found zero violations of the following:
  - level equals `levelFor(score)`
  - while playing, the dog count is exactly `dogCountFor(level)`
  - every new dog spawns at least 64 px from the cat
  - dogs and the cat stay inside the play area
  - every dog moves at exactly `dogSpeedFor(level)`
  - the item count stays at 3
  - a hit never costs more than 1 life
  - restart gives exactly 1 dog, 3 lives and score 0

  The shortest gap between two hits was exactly 90 steps (1.5 s). No dog stood still on any step.
- Ran my own headless Chromium check (not committed):
  - F1 works with real keys: hold A + ArrowLeft, release A, and the cat keeps moving left.
  - The canvas displays at 960x720.
  - A hit gives lives 2 and invuln 1.5. The cat pixel switches between drawn and background every 0.1 s, so the placeholder blinks.
  - `setState({score: 600})` + `step(1)` gives level 7 with 3 dogs.
  - The third hit gives `gameover`, and the state stays identical through 60 steps of input.
  - A real Space press + `step(1)` gives playing, score 0, lives 3, level 1, 1 dog, 3 items.
  - No console or page errors.

### Verification of M1 + M2 findings
| ID | Status | Evidence |
|---|---|---|
| F1 | FIXED | `src/input.js:27-45` tracks pressed codes in a `Set`; `read()` (`:53-58`) derives directions. Unit test `input.test.js:32-40`; verified with real keys in Chromium. |
| F2 | FIXED | `held()` removed; JSDoc at `src/input.js:22` updated. |
| F3 | FIXED | `src/main.js:20-22` sets the CSS size from `CONFIG.SCALE`; `style.css:19-26` no longer hard-codes it. E2E `smoke.spec.js:57-66`. (See G2 for one stale comment.) |
| F4 | FIXED | `src/game.js:133-155`: grid search for the farthest free spot, then the corner as a last resort, documented at `:107-117`. Tests `game.test.js:252-278`. |
| F5 | FIXED | `src/main.js:98-108` ignores `seed` and `rng`. E2E `smoke.spec.js:81-87`. |
| F6 | FIXED | `.gitignore` has `node_modules/`, `test-results/`, `playwright-report/`. |
| F7 | No change needed (informational). | |
| F8 | Open for the Tester (`gameplay.spec.js`). The Developer's new smoke checks cover part of it. | |

### M3 acceptance criteria
| AC | Status |
|---|---|
| 7 (dog part, deferred from M2) | Met: `startGame` calls `syncDogs`, which gives exactly 1 dog (`src/game.js:84-96`). Unit test plus E2E with a real Enter press. **Deferral closed.** |
| 8 | Met: in `gameover`, `update` only reacts to `start` (`src/game.js:343-347`). The unit test confirms the state is frozen over 120 steps of input. |
| 9 (logic) | Met: `mode`/`score` are kept on game over. The placeholder screen shows "GAME OVER", the final score and the restart prompt (`src/render.js:72-76`). The real screen is M4. |
| 10 | Met: unit test, plus my real-key check in Chromium. |
| 17 (dog-position part, deferred from M2) | Met: dog moves and spawns use only `state.rng`. Unit tests cover a 4,000-step ramped run and identical dogs at round start. **Deferral closed.** |
| 18 | Met (`checkHits`, `src/game.js:319-327`). |
| 19 | Logic met: the window is exactly 90 steps. `tickInvuln` runs before `checkHits` and snaps float drift to 0. The placeholder blink is drawn (`src/render.js:55-56`); the sprite blink is M4. |
| 20 | Met: dogs are clamped and reflected (`src/game.js:253-257`), and their speed is always `dogSpeedFor(level)` > 0. |
| 21 | Met (`levelFor`). The level is shown in the placeholder HUD. |
| 22 | Met: speed rises strictly, and dogs are rescaled on level-up with their direction kept (`src/game.js:235-243`). |
| 23 | Met for real play (see ruling 3 for the hook-only exception). |
| 24 | Met: round-start and ramp dogs spawn on an edge at least 64 px away. The fallback corner is always at least about 184 px away. |

### Rulings on the Developer's stated deviations
1. **New `tests/unit/input.test.js`: ACCEPT.** It is a unit test of an in-scope module and needs no DOM (it uses a plain `EventTarget`). The Planner should add it to the file tree in PLAN section 6 (see G4).
2. **Extra E2E checks in `tests/e2e/smoke.spec.js` (scale, 1 dog at start, setState ignores seed): ACCEPT.** They are fast and deterministic (`?manual=1` + `step`) and do not replace the Tester's `gameplay.spec.js`.
3. **Extra dogs are not removed if the score is lowered through `setState`: ACCEPT.** The game never lowers the score, so AC 23 holds in real play; my fuzz run confirmed this. Removing dogs would add code for a debug-only path. The behaviour must be visible in the code, not only in the DEV_LOG (see G1). Testers must use `reset()` + `start()` rather than lowering the score.
4. **Full 16x16 hitboxes for cat and dogs, left for T5.1: ACCEPT.** Tuning belongs to T5.1. Note for T5.1: the round-start dog heads towards the garden centre, where the cat starts. At 40 px/s from at least 64 px away, an idle player can be touched in about 1.2 s. That meets AC 24 but should be considered when tuning.

### Findings
| # | File:line | Severity | Finding | What to fix |
|---|---|---|---|---|
| G1 | `src/game.js:229-245`, `src/main.js:98-102` | minor | `syncDogs` only ever adds dogs. If the score is lowered through `setState`, the dog count stays above `dogCountFor(level)`. This is documented only in the DEV_LOG. | Add one line to the `syncDogs` comment and to the `setState` JSDoc: dogs are never removed, so use `reset()` + `start()` to go back to fewer dogs. |
| G2 | `src/config.js:2` | minor | The stale comment "scaled up 3x by CSS" is now wrong after F3 (`main.js` sets the size from `CONFIG.SCALE`). | Update the comment, e.g. "scaled up by CONFIG.SCALE, see main.js". |
| G3 | `docs/DEV_LOG.md` (M1 and M2 entries) | minor | The M1 and M2 entries still show `**Status:** READY FOR REVIEW`, although both were APPROVED in the first review. | Set them to APPROVED (and set this entry to APPROVED). |
| G4 | `docs/PLAN.md` section 6 (file tree) | minor (Planner) | `tests/unit/input.test.js` is not in the project structure. | Planner adds it. |
| G5 | `tests/unit/game.test.js:387-394` | minor | "dogs actually move every step" relies on seed 9 never leaving a dog clamped in a corner. A dog turned into a corner would not move for that one step, even though its speed is not 0 (AC 20 requires a non-zero speed, which holds). My fuzz run saw no stuck step in 6 million dog-steps, so this is theoretical. | Optional: none required. If it ever flakes after tuning, assert speed > 0 rather than a changed position. |

### Housekeeping
- My `npm run test:e2e` run created `test-results/`; I deleted it after the review.

---

## Review: M3 fixes (G1-G3) + M4 + M5 Developer tasks T5.1-T5.4 (DEV_LOG entry "M3 review fixes (G1 to G3) + M4: Pixel art, rendering and screens + M5 Developer tasks (T5.1 to T5.4)")

**Date:** 2026-12-10
**Reviewer verdict: CHANGES REQUESTED**

There is one major finding (H1): the pixel-font "P" reads as "F", so the title screen shows "NIGHT FROWL". Everything else is minor. Once H1 is fixed and the title is re-checked in a screenshot, this milestone can be approved without a full re-review.

### What I checked
- Read `docs/PLAN.md`. G4 is closed: `tests/unit/input.test.js` is now in the section 6 file tree.
- Read the new DEV_LOG entry and all changed files: `src/sprites.js`, `src/render.js`, `src/game.js`, `src/config.js`, `src/main.js`, `tests/unit/sprites.test.js`, `tests/unit/game.test.js`, `tools/capture-media.js`, `README.md`, `package.json`.
- Ran `npm test` myself: 100 tests, 15 suites, 100 pass, 0 fail.
- Ran `npm run test:e2e` myself: 4 passed (Chromium, headless).
- Ran `node tools/capture-media.js --out <scratch folder> --port 8093` myself. I did not write into `docs/media/`, which belongs to the Tester. The script exited 0, wrote `title.png`, `gameplay.png`, `gameover.png` and a 1.88 MB `gameplay.gif`, and the score went from 0 to 95 during the GIF. I looked at all three PNGs.
- Viewed the coordinator's title screenshot (`m4-title.png`) and a nearest-neighbour zoom of the word "PROWL".
- Re-ran my Node invariant fuzz from the M3 review (300 seeds x 20,000 steps, ramp up to level 10, 1,440 game overs). It found 0 violations of level, dog count, spawn distance, bounds, dog speed, item cap, one life per hit, restart, or the 90-step invulnerability gap.
- Scanned the repository outside `node_modules/` for image files (`png/gif/jpg/jpeg/webp/ico/bmp`): none found.

### Verification of the M3 findings
| ID | Status | Evidence |
|---|---|---|
| G1 | FIXED | `src/game.js:238-244` (`syncDogs` comment) and `src/main.js:98-103` (`setState` JSDoc). |
| G2 | FIXED | `src/config.js:2`. |
| G3 | FIXED | The DEV_LOG statuses at lines 10, 28 and 80 are APPROVED. |
| G4 | FIXED (Planner) | `docs/PLAN.md:155`. |
| G5 | Still minor, see H6 | |

### Acceptance criteria (M4 + Developer part of M5)
| AC | Status |
|---|---|
| 6 | Met in content: the title screen shows the name, "ARROWS / WASD TO MOVE" and the Enter/Space prompt. **But the name reads "NIGHT FROWL"** (H1). |
| 9 | Met: "GAME OVER", "FINAL SCORE n" from `state.score` (`src/render.js:192-198`) and the restart prompt. Checked in `gameover.png`. |
| 14 | Met: `catLeft` is a mirrored raster, chosen by `facing` (`src/render.js:159`). |
| 19 (visual) | Met: the cat is hidden on every other 0.1 s slice (`src/render.js:158`). |
| 25 a-c | Met: the unit tests check the colours by value (white 51 px, orange 24 = 14.9%, black 21 = 13.0%, outline separate from black). |
| 25 d | Met: in `gameplay.png` (1x sprite at 3x display) and on the title (4x), the cat clearly reads as white with orange and black patches. |
| 26 | Met: all art is palette plus rows in `src/sprites.js` and is rasterised to canvases at runtime. No image files are in the repo, and the smoke spec allows only `.html/.css/.js` requests. |
| 27 | Met: `imageSmoothingEnabled = false` on every context that draws scaled images. The title's 3x moon and 4x cat are whole-number scales, and the CSS scale is 3x. |
| 28 | Met: dark blue background, moon (HUD and title), grass tiles, bushes and a fence. |
| 29 | Met: `SCORE n`, hearts (full = remaining lives) and `LEVEL n`, all from state (`src/render.js:122-138`). |
| 4 | Met in Chromium (smoke spec). Firefox and Edge remain a Tester check. |
| 32 | Met: the README covers what the game is, Node 22+, how to run (plus the Python fallback), unit, E2E and media commands, and links to all four docs. |
| 33 | Tooling ready. The media itself is the Tester's job (T5.5): until `npm run media` writes into `docs/media/`, the three README images are broken links. |

### T5.1 tuning
- **First heading turned 50-80 degrees away from the cat** (`src/game.js:221-231`, `src/config.js:71-75`): **ACCEPT.** It answers my M3 note. The tests cover 300 seeds for the offset and for "an idle cat is not hit in the first 3 s". Ramp dogs still spawn at least 64 px away on an edge (AC 24 unchanged; confirmed by the fuzz).
- **12x12 contact boxes** (`HIT_INSET = 2`, `src/game.js:334-336`): **ACCEPT.** Movement, bounds, pickup and spawn distance still use the full 16x16 boxes, so AC 13, 16 and 24 are unaffected. AC 18 says "touching a dog". With transparent sprite margins, the inset boxes match what the player sees better than the full rectangles. The Planner should add one sentence to the plan saying that contact is measured on the inset hit boxes (see H7).
- **`DOG_BASE_SPEED` 45** (`src/config.js:59`): **ACCEPT.** AC 22 is still met (strictly rising), and level 10 at 93.6 px/s is slightly faster than the cat, as intended.

### Rulings on the Developer's stated deviations
1. **Wider M/N/W glyphs (variable-width font): ACCEPT.** The plan asks only for "a simple pixel font". `textWidth` and `glyphWidth` handle the widths and are unit-tested. The same freedom should be used for H1/H2.
2. **A full media script with an autopilot instead of a skeleton: ACCEPT.** It stays inside T5.3's tooling scope and only uses the public hook. It is deterministic (fixed seed, `?manual=1`, no live keys), and it checks AC 33's limits itself (GIF size, item collected, screenshots present). Running it into `docs/media/` and judging the output is still the Tester's job (T5.5).
3. **Extra `gameover.png`: ACCEPT.** It is harmless, and the Tester can use it in `TEST_REPORT.md` as evidence for AC 9.
4. **No collision with the fence or bushes: ACCEPT.** The plan lists them only as garden details. See H4 for a cosmetic side effect.
5. **No walk frames: ACCEPT.** The plan makes them optional; a single standing frame flipped by `facing` meets AC 14.

### Findings
| # | File:line | Severity | Finding | What to fix |
|---|---|---|---|---|
| H1 | `src/sprites.js:281` | **major** | The "P" glyph `['##.', '#.#', '##.', '#..', '#..']` reads as "F". Its bowl is closed by a single pixel at row 1, col 2, and the top-right corner is empty, so at 4x (with the drop shadow) the title clearly reads **"NIGHT FROWL"** (zoomed crop of `m4-title.png`). The same glyph appears in "PRESS ... TO START", "PLAY AGAIN" and in the README title screenshot. AC 6 requires the title screen to show the game name, and the title screenshot is the first thing a portfolio viewer sees. | Give P a clearly closed bowl, e.g. `['###', '#.#', '###', '#..', '#..']` (F stays `['###', '#..', '##.', '#..', '#..']`). Add a unit test in `tests/unit/sprites.test.js` that no two glyphs are identical and that P and F differ in the right-hand column of rows 0-2. Re-check the title in a fresh screenshot and record that in the DEV_LOG. |
| H2 | `src/sprites.js:280` (also `Q`, `:282`) | minor | "O" is `['.#.', '#.#', '#.#', '#.#', '.#.']` with clipped corners. At 4x, "GAME OVER" (`gameover.png`) reads somewhat like "GAME 0VER" or a diamond. It is still legible, so this is not major. | Recommended alongside H1: a 4-wide rounded O, e.g. `['.##.', '#..#', '#..#', '#..#', '.##.']` (widths up to 5 are already allowed by the test), and Q to match. |
| H3 | `src/sprites.js:283` | minor | After H1, "R" (`['##.', '#.#', '##.', '#.#', '#.#']`) will have a different top from "P". | Optional: make R match the new P (`['###', '#.#', '##.', '#.#', '#.#']`) so "PROWL" looks consistent. |
| H4 | `src/render.js:66`, `src/game.js:118-159` | minor | The fence is drawn over the top 16 px of the play area, but items (and the cat and dogs) can sit on it. In `gameplay.png` a yarn ball sits on the fence rails, which looks odd. This is an accepted design (ruling 4), so it is cosmetic only. | Optional: start item spawns below the fence row, or move the fence to sit visually above the play area. Must not change AC 13 or AC 24. |
| H5 | `src/render.js:89` | minor | The section comment "Text (3x5 pixel font)" is stale: glyphs are now 3-5 px wide. | Update it to "5-px-tall pixel font (variable width)". |
| H6 | `tests/unit/game.test.js:387-394` (follow-up to G5) | minor | My fuzz run now saw 1 step (in about 6 million dog-steps) where a dog's position did not change, because it was turned into a corner. AC 20 still holds (its speed is never 0). The unit test uses a fixed seed and passes, so there is no flake today. | No change needed now. If the test ever flakes, change it to assert speed > 0 and movement over 2 steps. |
| H7 | `docs/PLAN.md` AC 18 / section 6 | minor (Planner) | Contact now uses the inset 12x12 hit boxes (T5.1). AC 18's wording ("touching") doesn't say how contact is measured. | Planner adds one sentence to the plan: contact is measured on the hit boxes shrunk by `HIT_INSET`. |

### Notes for the Tester (T5.5)
- `npm run media` writes to `docs/media/` by default. In my scratch run it finished cleanly (exit 0). Re-run it after H1 is fixed so `title.png` shows the corrected "P".
- AC 33 needs collecting to be visible in the GIF. In my scratch run the score went from 0 to 95 during the 8 s GIF.

### Housekeeping
- My `npm run test:e2e` run created `test-results/`; I deleted it after the review. My media run wrote only to my scratch folder; nothing was written to `docs/media/`.

---

## Review: M4/M5 review fixes (H1-H5) (targeted re-review, DEV_LOG entry "M4/M5 review fixes (H1 to H5)")

**Date:** 2026-12-10
**Reviewer verdict: APPROVED** (M4 and the Developer part of M5, T5.1-T5.4)

### What I checked
- Read the new DEV_LOG entry, `src/sprites.js` (font), `src/game.js` (`spawnItem`), `src/config.js`, `src/render.js`, and the new tests.
- Ran `npm test` myself: 104 tests, 16 suites, 104 pass, 0 fail.
- Ran `npm run test:e2e` myself: 4 passed (Chromium, headless).
- Viewed the fresh captures `m4b-title.png`, `m4b-gameplay.png` and `m4b-gameover.png` (in the scratch folder).

### Verification
| ID | Status | Evidence |
|---|---|---|
| H1 | FIXED | `src/sprites.js:281`: P is `['###','#.#','###','#..','#..']`, with a closed bowl distinct from F (`:271`) and 9 (`:301`). The new unit tests check that every glyph is unique and that P and F differ. **By eye, the title now reads "NIGHT PROWL"** in `m4b-title.png`, and "PRESS" and "PLAY AGAIN" read correctly. |
| H2 | FIXED | `src/sprites.js:280,282`: O and Q are 4 wide and rounded. **"GAME OVER" reads cleanly** in `m4b-gameover.png`, and O is distinct from the digit 0. |
| H3 | FIXED | `src/sprites.js:283`: R now has the same top as P, so "PROWL" looks consistent. |
| H4 | FIXED | `src/config.js:28` `FENCE_HEIGHT`. `src/game.js:125-155` uses `minY` below the fence for the random tries and both fallbacks. Bounds for the cat and dogs are unchanged, so AC 13 and AC 24 are unaffected, and AC 16 still holds (the fallback corner never overlaps the player). There is a unit test over 200 seeds plus 300 refills. No item sits on the fence in `m4b-gameplay.png`. |
| H5 | FIXED | `src/render.js:89`. |
| H6 | No change, as agreed. | |
| H7 | FIXED (Planner) | `docs/PLAN.md` AC 18 now defines contact on the boxes shrunk by `HIT_INSET`. |

### Findings
| # | File:line | Severity | Finding | What to fix |
|---|---|---|---|---|
| J1 | `src/sprites.js:258-262` | minor | The font header comment still says "M, N and W are wider"; O and Q are now 4 wide too. | Change it to "M, N, O, Q and W are wider". This is optional and does not block approval. |

### Note for the Tester
- `docs/media/` does not exist yet. Run `npm run media` (T5.5) so the README title screenshot shows the fixed P, then verify AC 33.

### Housekeeping
- My `npm run test:e2e` run created `test-results/`; I deleted it after the review.

---

## Review: M6 (v2): pace, twist framework, sprinter and 4th dog (DEV_LOG entry "M6 (v2): Pace, twist framework, sprinter and 4th dog (T6.1 to T6.5)")

**Date:** 2026-12-10
**Reviewer verdict: APPROVED**

There are no blocker or major findings. All findings below (K1-K4) are minor; fix them in M7 or M9.

### What I checked
- **Plan:** read `docs/PLAN.md` Revision 3 (section 4 "v2", section 6 v2 design notes and hook additions, AC 20-23 as amended, AC 34-39, 56, 57, and the M6 task list).
- **Code:** read the DEV_LOG entry and all M6 code: `src/config.js`, `src/game.js`, `src/main.js`, `src/render.js` (banner, "!" marker, sprinter facing), `src/sprites.js` (`alert` sprite and `,` glyph).
- **Tests:** read `tests/unit/twists.test.js` (new), the changed parts of `tests/unit/game.test.js`, and the changed parts of `tests/e2e/gameplay.spec.js`.
- **`npm test`:** 136 tests, 23 suites, 136 pass, 0 fail.
- **`npm run test:e2e`:** 50 passed (Chromium, headless).
- **v2 fuzz (Node, not committed):**
  - **Setup:** 200 seeds x 15,000 random-input steps. Start levels were mixed (1, 5, 7, 8, 10), the score was bumped regularly, and rounds restarted automatically on game over. In total: 2,243 game overs, max level 10, 3,315 level-ups, 3,949 warnings, 3,831 charges (60 of them ended early at a wall).
  - **No violations of these rules:**
    - level equals `levelFor(score)`
    - exactly one `levelup` per update in which the level rose, and none otherwise
    - banner text is exact for 7-10, present for exactly 150 steps, and absent for 2-6
    - dog count is exactly 1/2/3/4 per `dogCountFor`
    - every new dog spawns at least 64 px from the cat
    - dogs stay inside the play area
    - non-sprinting dogs always move at exactly `dogSpeedFor(level)`
    - `sprint` exists only on `dogs[0]` and only from level 7
    - phase order is always roam -> warn -> charge -> roam
    - warn is always exactly 45 steps at speed 0, with exactly one `sprinterWarn`
    - charge lasts 60 steps or fewer
    - roam lasts 240-360 steps
    - the first warning came at least 241 steps after the level 7 banner appeared (the banner lasts 150 steps)
    - a restart returns to the start level with `['start']`
    - a hit never costs more than 1 life, and the item count stays at 3
  - **One expected difference:** in 4 of 3,831 charges, the charge speed was 1.6 x the *previous* level's speed. This happens when warn turns into charge in the same update in which a pickup raises the level, because dogs move before `syncLevel`. It is consistent with ruling 4 below.
- **Browser check (headless Chromium, my own server on port 8097, stopped by its PID):**
  - With `?seed=42&manual=1&level=7`, `start()` gives level 7, score 450, 3 dogs, the level 7 banner, events `['start']`, and `audio` all false.
  - Forcing a warning gives `sprinterWarn`. The "!" bubble is clearly visible above the dog, and the dog faces the cat.
  - `setLevel(10)` gives 4 dogs, the level 10 banner and `['levelup']`.
  - Both banners are readable at 2x (widths 238 and 258 px out of 320).
  - No console errors.

### Acceptance criteria
| AC | Status |
|---|---|
| 34 | Met: `LEVEL_POINTS: 75`. Boundaries 74/75/674/675 are unit-tested, and the HUD shows the level. |
| 35 | Met: `{ level: 8, count: 4 }`. The 4th dog follows the AC 24 spawn rule (unit test over 100 seeds with varied cat positions, plus my fuzz). |
| 36 | Met: `twistsFor` (`src/game.js:50-59`). The flags accumulate. |
| 37 | Met: exact texts (`src/config.js:97-102`), 150 steps, none for levels 2-6, gameplay keeps running, and the higher banner wins on a double crossing (`src/game.js:334-343`). The banner is drawn after the HUD and before the "!" marker. Drawing it above the darkness is for M7 to keep. |
| 38 | Met: only `dogs[0]`, from level 7, with the phase cycle and timings (`src/game.js:361-441`). The first warning cannot come before the banner ends (`:369`). |
| 39 | Logic met: warn and charge use the normal `checkHits` (unit-tested). The "!" is visible (my screenshot). The darkness part is M7, and the E2E screenshot is the Tester's T6.6. |
| 56 (M6 parts) | Met: `?level=N` accepts only a plain integer 1-10 (`src/main.js:18-22`). `setLevel(n)` works in playing mode only. `getState` has `banner`, `events`, `dogs[].sprint`, `items[].ttl`, `darkness`, `goldenFish`, `goldenTimer` and `audio`. `audioLog`/`clearAudioLog` are M8. |
| 57 (banners) | Met: every banner character has a glyph (unit test). The new `,` glyph reads correctly. |
| 20, 22 (amended) | Met: only the sprinter in warn or charge is exempt. |
| 21, 23 (amended) | Replaced by AC 34 and 35, which are met. |

### Are the changed test expectations justified, or just loosened?
I checked every change the DEV_LOG lists.
- `game.test.js:338` (levelFor table), `:350` (dog counts 1..4) and `:429` (level follows score) were changed to the AC 34 and AC 35 values. They are as strict as before.
- `game.test.js:380-390`: the 6000-step test skips the speed check **only** for `dogs[0]` while it is in `warn` or `charge`, which is exactly the amended AC 20/22 exception. It still checks bounds for all dogs and the speed of the roaming sprinter. Those two phases are checked more strictly in `twists.test.js` (speed 0 and no movement during warn; exactly 1.6x during charge).
- `game.test.js:540-544`: the frozen-state test now first asserts `events === ['hit','gameover']`. It then compares everything except `events`, which by design holds only the last update's events. Nothing else was loosened.
- `game.test.js:551`: 4 dogs at score 700 (level 10) follows AC 35.
- `gameplay.spec.js:451-499` (the Tester's file): the boundary scores were changed to 75-point values, and 4 dogs are expected from level 8. Only a warning or charging sprinter is excluded from the level-speed check, and the level-10 test now asserts the exact speed for each phase (0 for warn, 1.6 x 93.6 for charge, 93.6 otherwise). That is stricter, not looser.

**Ruling:** all changes are justified by the amended ACs. The Tester should note in T6.6 that these two E2E tests were edited by the Developer.

### Rulings on "Decisions to review"
1. **One `levelup` per update: ACCEPT.** Below level 10, one update can gain at most 75 points (3 yarns at 25), so it can cross at most one level boundary. In real play this is the same as "once per level 2-10", which my fuzz confirmed (one per level-raising update, every time). The bigger amounts in M7 (double points, +250 Golden Fish) only happen at level 10, where no level is left to cross. A `setLevel` jump playing a single jingle is the sensible behaviour.
2. **No `levelup` at a `?level=N` round start: ACCEPT.** The AC 51 mapping plays `meow` for a round start, and a jingle on top of it would be wrong. The banner still shows, as AC 56 requires.
3. **Wall stop = "the charge move was clamped by a wall": ACCEPT.** The dog and cat are the same size and the cat is always inside the play area, so the charge direction never points into a wall the dog is already touching. A charge along a wall therefore correctly continues. My fuzz saw 60 early stops, all ending inside the play area.
4. **Level-up mid-charge keeps the charge speed: ACCEPT.** The warn speed of 0 and the charge speed are both phase-specific (amended AC 22), and the new speed applies at the next roam. This includes the same-update case found by the fuzz (warn turns into charge, then a pickup raises the level). The Planner should make AC 38's wording precise (K2).
5. **A warning sprinter faces the cat: ACCEPT.** It is render-only (`src/render.js:150-152`) and helps readability.

### Findings
| # | File:line | Severity | Finding | What to fix |
|---|---|---|---|---|
| K1 | `tests/unit/twists.test.js:335-336` | minor | The level-up-mid-charge test asserts the speed only `if (dog.sprint.phase === 'charge')`, so it would pass without checking anything if the phase were wrong. | Assert `dog.sprint.phase === 'charge'` after `reach(s, 8)` (one step into a 60-step charge, away from any wall), then check the speed. |
| K2 | `docs/PLAN.md` AC 38 | minor (Planner) | "at `1.6 x dogSpeedFor(level)`" doesn't say which level applies when the level changes during warn or charge, including the same update in which the charge starts. | Planner: say "the level at the moment the charge starts; a level-up during warn or charge takes effect at the next roam". |
| K3 | `src/render.js:174-186` | minor | The banner is a 0.85-opaque strip from y 40 to 61, over the play area. For 2.5 s, a dog (or the cat) in that strip is almost hidden while gameplay keeps running, so a hit can come from an unseen dog. AC 37 allows the banner but asks for it to be readable, which it is. | Optional, in M7 or M9: lower the strip's opacity, or draw dogs and the cat faintly above it. Check again once darkness exists, because the banner must stay above the darkness. |
| K4 | `src/game.js:5-7` | minor | The header comment's "mode state machine (title -> playing -> gameover -> playing)" will be out of date once M7 adds `win`. | Update it in M7. |

### Notes for the Tester (T6.6)
- Cover in `tests/e2e/twists.spec.js`: banner screenshots, the "!" screenshot, the 4th dog via `setLevel(8)`, and `?level=N` with invalid values (the smoke spec already covers some of these).
- The Developer edited two tests in `gameplay.spec.js` for the amended ACs (see above). I reviewed them and found them justified.

### Housekeeping
- My `npm run test:e2e` run created `test-results/`; I deleted it after the review.
- My temporary server ran on port 8097 and was stopped by its own PID. No other process was touched.
