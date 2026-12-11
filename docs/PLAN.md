# Night Prowl: Project Plan

Project folder: `Night explorer`. Game title: **Night Prowl**.
Owner of this document: Planner. Changes to scope go through the Planner.

**Revision history**
- Revision 1: first plan.
- Revision 2: the user's answers to the open questions are applied. v1 has dogs only (no flashlight beams). Playwright is the official browser-test tool. The README gets screenshots and a GIF. Later edits from reviews: hook rules (REVIEW.md ruling 1), `tests/unit/input.test.js` (G4), and the hitbox inset (H7).
- **Revision 3 (v2)**: v1 (M1-M5) is done. Every milestone is APPROVED and the Tester verdict is READY (`docs/TEST_REPORT.md`). This revision adds v2:
  - synthesized sound and music, including cat sounds
  - a win condition (the Golden Fish)
  - twists for levels 7-10
  - a faster level pace (75 points per level)

  New acceptance criteria are AC 34-59, built in milestones M6-M9. A few v1 criteria are amended for v2 and are marked *(v2: ...)* in section 7. v1 content is otherwise unchanged.

---

## 1. Overview and final goal

**Night Prowl** is a small top-down arcade game that runs in a desktop browser. A calico cat sneaks around a moonlit garden at night. It collects fish and balls of yarn for points and avoids roaming dogs. As the score rises, the dogs get faster and more of them appear. After 3 hits the game is over, and the player sees the final score and can restart.

**v2 adds:**
- **A goal.** At level 10 a Golden Fish appears. Catching it wins the game.
- **Twists from level 7:**
  - level 7: a sprinter dog
  - level 8: a 4th dog
  - level 9: darkness
  - level 10: items that vanish, plus the Golden Fish
- **A faster climb.** The levels come quicker, so a full run to a win takes a few minutes.
- **Sound.** Synthesized sound effects, cat sounds and soft looping night music. M toggles mute.

**Final goal:** a finished, polished and *tested* mini-game that can be played by opening a local page, with no build step and no downloaded game assets (no image or audio files). The way it is built is part of the deliverable. It is a portfolio piece that shows an AI agent team workflow:

`planner -> developer -> reviewer -> tester`

These documents are part of the portfolio and must stay accurate and readable:

| File | Owner | Purpose |
|---|---|---|
| `docs/PLAN.md` | Planner | This plan: scope, acceptance criteria, milestones (v1 and v2) |
| `docs/DEV_LOG.md` | Developer | One entry per task: what was built, decisions, how to verify |
| `docs/REVIEW.md` | Reviewer | Review per milestone against this plan: APPROVED / CHANGES REQUESTED |
| `docs/TEST_REPORT.md` | Tester | Unit and Playwright test results mapped to the acceptance criteria numbers. v2 adds its own section plus a full v1 regression |
| `README.md` + `docs/media/` | Developer (text), Tester (media) | Front page of the portfolio: screenshots, a short gameplay GIF, how to run and test, links to the four docs |

---

## 2. Target users and use cases

**Primary audience: portfolio viewers** (recruiters, engineers, hiring managers).
- They see the README screenshots and GIF, then open the game and play one or two rounds in under 2 minutes.
- In v2 they can jump straight to the finale with `?level=10` to see the Golden Fish chase.
- They read the docs to see how the agent team planned, built, reviewed and tested it, across two versions.

**Secondary audience: casual players** on a desktop browser who want a short arcade round with a clear goal (win in a few minutes).

**Use cases**
- UC1: Start a round from the title screen with the keyboard.
- UC2: Move the cat, collect items and watch the score go up.
- UC3: Avoid dogs. Get hit, lose a life, and keep playing.
- UC4: Reach game over, see the final score, and restart right away.
- UC5 (developer/tester): Drive the game in a predictable way from automated tests (seeded RNG, stepping by hand, state inspection), both in Node and in headless Chromium with Playwright.
- UC6 (v2): Survive the twists of levels 7-10, catch the Golden Fish and see the win screen.
- UC7 (v2): Hear the game (music, effects, cat sounds), and mute or unmute it with M.
- UC8 (v2, developer/tester): Check which sounds fire on which game events through an audio event log, without listening.

---

## 3. User scenarios (step by step)

**S1: First play**
1. The user starts the local server (`npm start`, which runs `node tools/serve.js`) and opens `http://localhost:8080`.
2. The title screen shows "NIGHT PROWL", the calico cat sprite, the controls (Arrows / WASD to move) and "Press Enter or Space to start". *(v2: it also shows "M: SOUND" and the goal "CATCH THE GOLDEN FISH AT LEVEL 10".)*
3. The user presses Enter. The game starts with Score 0, Lives 3 and Level 1 shown in the HUD. *(v2: this first key press also unlocks audio. A meow plays and the night music starts.)*
4. The user moves the cat with the arrow keys or WASD. The cat cannot leave the play area.
5. The cat touches a fish. The fish disappears, the score goes up by 10, and a new item spawns somewhere else. *(v2: a blip plays.)*
6. The cat touches a yarn ball. The score goes up by 25. *(v2: a sparkle plays.)*

**S2: Taking a hit**
1. A dog roams the garden. The cat touches the dog.
2. Lives go from 3 to 2. The cat blinks for about 1.5 s and cannot be hit again during that time. *(v2: a woof thump and a cat hiss play.)*
3. After the blinking stops, touching a dog costs another life.

**S3: Difficulty ramp**
1. The score passes the first level threshold. The level goes up to 2 (shown in the HUD), and the dog moves faster. *(v1: 100 points. v2: 75 points. A level-up jingle plays.)*
2. At level 3 a second dog runs in from the edge of the garden. At level 6 a third dog joins. Every level makes all dogs a bit faster.

**S4: Game over and restart**
1. The third hit brings lives to 0. Gameplay stops. *(v2: the music stops and a game-over sound plays.)*
2. The game-over screen shows "GAME OVER", the final score and "Press Enter or Space to play again".
3. The user presses Enter. A new round starts with Score 0, Lives 3, Level 1, one dog, and items reset.

**S5: Automated test run (Tester)**
1. The Tester runs `npm test`. The Node built-in runner runs the pure logic unit tests in `tests/unit/` with no browser and no installed packages.
2. The Tester runs `npm install` and `npx playwright install chromium` once, then `npm run test:e2e`. Playwright starts the local server, opens `http://localhost:8080/?seed=42&manual=1` in headless Chromium, drives the game through keyboard events and `window.__nightProwl`, and checks state, console output and screenshots.
3. The Tester runs `npm run media` to capture README screenshots and a short gameplay GIF into `docs/media/`.
4. *(v2)* The Tester checks sound behavior with `__nightProwl.audioLog()` and unit tests that use a fake AudioContext.

**S6 (v2): The twist levels**
1. At 450 points the cat reaches level 7. The banner "LEVEL 7: WATCH OUT, SPRINTER!" shows for 2.5 s.
2. A few seconds later one dog stops, a "!" pops up above it and an alert sound plays. After 0.75 s the dog charges in a straight line at where the cat was, for 1 s. The cat sidesteps.
3. Level 8 (525 points): the banner "LEVEL 8: ANOTHER DOG!" shows, and a 4th dog runs in from the edge.
4. Level 9 (600 points): the banner "LEVEL 9: LIGHTS OUT!" shows. Only a circle around the cat is visible. The HUD, the banner and the sprinter's "!" stay visible.

**S7 (v2): The Golden Fish and the win**
1. Level 10 (675 points): the banner "LEVEL 10: CATCH THE GOLDEN FISH!" shows. Items now give double points but vanish after 4 s (they blink before vanishing), and only 2 are on screen.
2. 2 s later a glowing Golden Fish appears far from the cat. It wanders slowly, and when the cat comes close it flees and zig-zags.
3. The cat herds it toward a wall or corner while dodging 4 dogs in the dark.
4. A dog hits the cat. The cat loses a life, and the Golden Fish escapes to a new spot far away.
5. The cat catches the Golden Fish. A fanfare and a purr play, and the music stops.
6. The win screen shows "YOU WIN!", the final score, the lives left, the time (for example 3:12) and "Press Enter or Space to play again".
7. The user presses Enter. A new round starts at level 1.

**S8 (v2): Muting**
1. During play the user presses M. All sound goes silent, and the HUD speaker icon shows a crossed-out speaker.
2. The user presses M again. Sound comes back and the icon shows sound on. Gameplay is not affected either way.

---

## 4. Features

### MVP (must-have, v1) - DONE
- Title screen, playing state, game-over screen with final score, restart.
- Keyboard movement with Arrow keys and WASD (8 directions, diagonal speed normalized). Enter or Space to start and restart.
- Player cat: a **calico** pixel-art sprite (white base with orange and black patches). It faces left or right based on movement and blinks while invulnerable.
- Collectibles: fish (+10) and yarn (+25), placed at random (seeded RNG) with a cap on how many are on screen.
- Hazard: **dogs** only. They roam the garden, bounce off the walls, and change direction now and then (seeded RNG).
- 3 lives. About 1.5 s of invulnerability after a hit. Game over at 0 lives.
- Difficulty ramp tied to score:
  - level = 1 + floor(score / 100), max 10. *(v2: 75 points per level.)*
  - Dog speed goes up with every level (for example, base speed x (1 + 0.12 x (level - 1))).
  - Dog count: 1 dog at levels 1-2, 2 dogs from level 3, 3 dogs from level 6. *(v2: 4 dogs from level 8.)*
  - New dogs enter from a screen edge, away from the player.
- HUD: score, lives (shown as small hearts), level.
- Moody night look: dark blue and purple palette, a moon, garden details (grass tiles, a few bushes, a fence).
- Pixel art defined in code: palettes plus pixel strings/arrays, pre-rendered to offscreen canvases, drawn with `imageSmoothingEnabled = false` and integer scaling.
- Testability: pure logic modules, seedable RNG, a manual-step mode, and the `window.__nightProwl` debug hook. Unit tests run in Node, and browser tests run in Playwright.
- Showcase: a README with screenshots and a short gameplay GIF captured by the Tester.

### v2 (must-have for this version)

**Pace**
- 75 points per level (`CONFIG.LEVEL_POINTS = 75`). Level 10 starts at 675 points. Dog speed per level is unchanged from v1 (45 px/s at level 1, 93.6 px/s at level 10).
- Why 75: an item is worth about 14.5 points on average (70% fish at 10, 30% yarn at 25).
  - With 100 points per level, level 10 (900 points) needs about 62 items. In v1 tuning that came to roughly 4-5 minutes of real play with dodging, which is too long for a portfolio viewer.
  - With 75 points per level it needs about 47 items, roughly 2-3 minutes with dodging, plus about 20-40 s for the Golden Fish chase. That is a full run to a win in about 3 minutes.
  - Each level still lasts about 5 items, which is long enough to notice each twist before the next one arrives.
  - Going lower (for example 50) would rush the twist levels, and each would last only a few seconds.

**Twists (they accumulate: level 10 has all of them)**

| Level | Twist | Banner text (shown 2.5 s when the level is first reached) |
|---|---|---|
| 7 | **Sprinter dog**: one dog (`dogs[0]`) charges at the cat now and then, after a visible "!" warning | `LEVEL 7: WATCH OUT, SPRINTER!` |
| 8 | **A 4th dog** joins | `LEVEL 8: ANOTHER DOG!` |
| 9 | **Darkness**: only a circle of radius 64 px around the cat is visible. The HUD, banners, "!" markers and the Golden Fish are drawn on top | `LEVEL 9: LIGHTS OUT!` |
| 10 | **Vanishing items** (2 on screen, 4 s lifetime, double points) + **the Golden Fish** | `LEVEL 10: CATCH THE GOLDEN FISH!` |

- **Sprinter cycle:**
  - *roam*: normal movement for a random 4-6 s (seeded).
  - *warn*: 0.75 s. The dog stands still, a "!" shows above it, and the alert sound plays.
  - *charge*: 1.0 s in a straight line toward the cat's center as it was when the charge began, at 1.6 x the level's dog speed. The charge ends early if the dog reaches a wall.
  - Then *roam* again with a new random heading.
  - The first warning comes no earlier than the end of the level 7 banner.
- **Vanishing items (level 10):**
  - The item cap is 2.
  - Each item lives 4.0 s and blinks during its last 1.0 s.
  - An expired item is replaced right away.
  - Fish are worth 20 and yarn 50.
  - Items already on screen when level 10 begins get a fresh 4.0 s lifetime. If there are 3, nothing respawns until fewer than 2 remain.

**The Golden Fish and winning**
- It exists only at level 10. It appears 2.0 s after level 10 begins, at a random spot in the play area that is at least 96 px (center to center) from the cat and does not overlap a dog. There is only ever one.
- Size 12x12, with a gold palette and a slight shimmer or glow. It is drawn above the darkness.
- **Movement:**
  - **Wander**: when the cat's center is more than 80 px away, it moves at 30 px/s and changes heading every 0.6-1.2 s.
  - **Flee**: when the cat's center is within 80 px, it moves directly away from the cat at **72 px/s (0.8 x the cat's 90 px/s)**, turned by a random jink of up to ±45° that is re-rolled every 0.6-1.2 s (seeded).
  - It stays inside the play area and slides along walls, so it can be cornered.
  - It is **catchable** because it is slower than the cat, and **challenging** because of the zig-zag, the 4 fast dogs, the sprinter and the darkness.
- **Catch**: when the cat's full 16x16 box overlaps the fish's 12x12 box, the player gets +250 points and the mode becomes `win`. Within a frame, pickups are checked before dog hits, so a catch on the same frame as a hit wins without losing a life.
- **Hit while chasing**: the normal rules apply (lose 1 life, invulnerability). The Golden Fish also **escapes**: it respawns right away at a new spot following the spawn rule above. If that hit was the last life, it is game over, not a win.
- **Win screen**: shows "YOU WIN!", the final score, the lives left and the time. The time is the round play time `state.time`, shown as m:ss. Enter or Space plays again (same reset as after game over). All updates stop in `win` mode.
- A win is impossible below level 10.

**Sound (Web Audio API, all synthesized, no audio files)**
- Audio is created only after the first key press in the page (browser autoplay policy). The unlock happens inside the keydown handler, before the game handles that key, so the meow for a round started by the very first Enter press is audible.
- **Event-to-sound mapping:**

  | Game event | Sound(s) |
  |---|---|
  | Round start (from title, game over or win) | `meow` (cat) |
  | Fish picked up | `blip` |
  | Yarn picked up | `sparkle` |
  | Cat hit by a dog | `woof` (thump) + `hiss` (cat yowl) |
  | Level up (each of levels 2-10, once) | `levelup` jingle |
  | Sprinter warning ("!") | `alert` |
  | Game over | `gameover` |
  | Win (Golden Fish caught) | `fanfare`, then `purr` (happy meow + purr) |

- Cat sounds are synthesized:
  - **meow**: a pitch glide up then down (for example 450 -> 800 -> 450 Hz over about 0.35 s) through a low-pass filter.
  - **hiss**: a burst of filtered noise, about 0.4 s.
  - **purr**: a short rising meow, then a low rumble of about 25 Hz pulses for about 0.8 s.
- **Background music**: a soft, looping night chiptune. It is defined as note data (about 84 BPM, 8 bars, a triangle-wave bass and a quiet pulse melody). It plays in title and playing modes and stops on the game-over and win screens, where the sound for that screen plays instead. It starts again with a new round. Music volume is at most half the effect volume.
- **Mute**: M toggles mute in any mode (master gain 0). A speaker icon at the right of the HUD shows on or off. The setting lives in memory only and is not saved.
- **Testable**: `src/sounds.js` is pure data (recipes, the event mapping, the music notes). `src/audio.js` takes an injected AudioContext factory and keeps an **audio event log**. If Web Audio is missing or fails, the game runs silently with no errors and still logs.

**Hook and debug additions**
- `?level=N` URL param: rounds start at level N, with the score set to that level's threshold. This is for demos, tests and media.
- New hook methods: `setLevel(n)`, `audioLog()` and `clearAudioLog()`. `getState()` gains fields for the golden fish, the banner, darkness, sprinter phase, item lifetimes and audio. See section 6.

### Later (nice-to-have, OUT of scope for v2)
- Flashlight beam hazard (sweeping light cones from the edges of the garden).
- Responsive canvas scaling for small windows. The Tester's bug **B1**: the fixed 960x720 canvas overflows windows shorter than about 730 px. The user chose to skip it.
- The Reviewer's note **J1**: the font header comment in `src/sprites.js` should list all wide glyphs ("M, N, O, Q and W"). Cosmetic. The user chose to skip it.
- Persistent high score and settings, including the mute setting (localStorage).
- Multiple levels or maps (for example a rooftop stage).
- Mobile and touch controls.
- Pause key, settings menu, volume slider, gamepad support.
- Music that changes with level or tempo. More cat sounds (for example idle purring).
- Animated sprite frames beyond a simple walk and blink, particle effects.

---

## 5. Tech stack

| Choice | Reason |
|---|---|
| **HTML5 Canvas 2D** | Built into every desktop browser. Pixel-art drawing is easy and needs no library. |
| **Plain JavaScript, ES modules** (`<script type="module">`) | No framework and no build step. Modules give a clean split between logic and rendering, and Node can import the same files for tests. |
| **Tiny Node static server** (`tools/serve.js`, about 40 lines, `node:http` only) | ES modules do not load over `file://`. Node is already needed for tests, so one runtime covers everything, and playing needs no `npm install`. Fallback: `python -m http.server 8080`. |
| **Node.js 22+** | Current LTS line. `node --test` expands glob patterns itself on this version, so `"tests/unit/*.test.js"` works the same on Windows, macOS and Linux. |
| **`node:test` + `node:assert`** | A test runner built into Node with zero dependencies. It covers the pure game logic (`npm test`). |
| **Playwright (`@playwright/test`, devDependency, Chromium only)** | The official browser-test tool (approved by the user). It covers headless end-to-end checks, console-error checks, screenshots and capturing README media. Its `webServer` option starts `tools/serve.js` automatically. Players do not need it. |
| **GIF creation: `gifenc` + `pngjs` (devDependencies)** | Turns the frames Playwright captures into a GIF in pure JavaScript, so no ffmpeg install is needed. Only the Tester's `npm run media` uses them. |
| **`package.json` with `"type": "module"`** | Lets Node treat the `.js` files as ES modules. The scripts are `start`, `test`, `test:e2e` and `media`. Its only dependencies are dev/test dependencies. |
| **Seeded PRNG (mulberry32)** | Gives repeatable spawns, dog paths, sprinter timings and Golden Fish paths for tests and bug reports. |
| **v2: Web Audio API** (OscillatorNode, a noise AudioBuffer made in code, GainNode, BiquadFilterNode) | Built into browsers. It can synthesize every effect, the cat sounds and the chiptune from code, with no audio files and no library. That fits the "no asset files" rule. |
| **v2: a fake AudioContext in tests** (`tests/unit/helpers/fake-audio.js`) | Lets Node unit tests check what the audio module schedules without a browser or speakers. |

Why not a single HTML file? A single file would open with a double-click. But Node could not import the logic for unit tests, and the code would be harder to review. Multiple modules plus a zero-dependency server is the better trade for a project whose whole point is review and testing.

---

## 6. Project structure

```
Night explorer/
  CLAUDE.md
  README.md                 # what it is, screenshots + GIF, how to run, how to test, links to docs/
  package.json              # "type":"module"; scripts: start, test, test:e2e, media; devDeps only
  playwright.config.js      # Chromium only, baseURL http://localhost:8080, webServer: node tools/serve.js
  index.html                # canvas + <script type="module" src="src/main.js">
  style.css                 # dark page, centered canvas, image-rendering: pixelated
  tools/
    serve.js                # zero-dependency static file server (port 8080, correct MIME for .js)
    capture-media.js        # Tester: drives the game with Playwright, writes PNGs + GIF to docs/media/
  src/
    config.js               # constants: logical size, speeds, points, level thresholds, dog counts, timings (+ v2 twist/golden/audio constants)
    rng.js                  # createRng(seed) -> { next(), range(a,b), int(a,b) } (mulberry32)
    collision.js            # pure: rectsOverlap, rectInside / clamp helpers
    game.js                 # pure: createGame(seed), update(state, input, dt), startGame, levelFor(score), dogCountFor(level), dogSpeedFor(level)
                            #   v2: twistsFor(level), bannerFor(level), sprinter cycle, item lifetimes, golden fish, win, state.events
    input.js                # DOM: keyboard -> { up, down, left, right, start, mute } (arrows + WASD + Enter/Space + M)
    sprites.js              # pure data: palettes + pixel rows for cat, fish, yarn, dog, heart, tiles, moon
                            #   v2: goldenFish, alert "!", speakerOn, speakerOff, extra font glyphs (: , ! etc.)
    sounds.js               # v2, pure data: SOUNDS recipes, EVENT_SOUNDS mapping, MUSIC note data
    audio.js                # v2: createAudio({ createContext }) -> unlock/play/toggleMute/music/log; no globals touched at import
    render.js               # DOM: pre-render sprites to offscreen canvases; draw(state, ctx)
                            #   v2: banner, "!" markers, darkness mask, item blink, golden fish, win screen, speaker icon
    main.js                 # bootstrap: canvas setup, fixed-timestep loop, URL params, window.__nightProwl
                            #   v2: audio unlock on first keydown, drains state.events -> audio, ?level=N, new hook methods
  tests/
    unit/                   # node:test, run by `npm test`
      rng.test.js
      collision.test.js
      game.test.js          # movement, bounds, collecting, scoring, hits, lives, i-frames, levels, dog ramp, restart
      sprites.test.js       # sprite dimensions/palette checks incl. calico check (+ v2 sprites)
      input.test.js         # keyboard mapping (arrows/WASD, Enter/Space edge-trigger) (+ v2: M edge-trigger)
      twists.test.js        # v2: pace, twistsFor, banners, sprinter cycle, 4th dog, vanishing items, events
      golden.test.js        # v2: golden fish spawn/wander/flee/escape, catch order, win mode, determinism
      sounds.test.js        # v2: recipe validity, event mapping completeness, music loop data
      audio.test.js         # v2: audio module with fake AudioContext (unlock, play, mute, music, log, failure fallback)
      helpers/
        fake-audio.js       # v2: minimal fake AudioContext/nodes that record calls
    e2e/                    # Playwright, run by `npm run test:e2e`
      smoke.spec.js         # page loads, no console errors, no external requests, hook present
      gameplay.spec.js      # title -> play -> collect -> hit -> game over -> restart via keyboard + hook
      twists.spec.js        # v2: banners, sprinter "!", 4th dog, darkness pixel checks, vanishing items
      win.spec.js           # v2: golden fish appears at L10 only, catch -> win screen -> restart
      audio.spec.js         # v2: unlock on first key, audio log per event, M mute + HUD icon, no audio requests
  docs/
    PLAN.md  DEV_LOG.md  REVIEW.md  TEST_REPORT.md
    media/                  # README screenshots + GIF (captured by Tester; NOT game assets)
```

**Hard rules**
- `config.js`, `rng.js`, `collision.js`, `game.js`, `sprites.js` and *(v2)* `sounds.js` must not use `window`, `document`, canvas or audio APIs, so Node can import them. Only `input.js`, `render.js`, `main.js` and *(v2)* `audio.js` may touch browser APIs. `audio.js` must also be importable in Node: it reaches the AudioContext only through the injected factory, and only inside `unlock()`.
- The game never loads image or audio files. The only image files in the repository are the README media in `docs/media/`. There are no audio files at all.
- *(v2)* Game logic never calls audio. `update()` only appends event names to `state.events`, and `main.js` passes them to the audio module.

### Key design details for the Developer

- **Logical resolution** is 320 x 240 pixels, drawn to a 320 x 240 canvas and scaled up 3x with CSS (960 x 720). `image-rendering: pixelated` is set in CSS and `ctx.imageSmoothingEnabled = false` is set in code. The top 16 px are the HUD strip, and the play area is below it.
- **Fixed timestep**: `update(state, input, dt)` with `dt = 1/60` s. `main.js` gathers real time in an accumulator and calls `update` in fixed steps.
- **State shape** (a guide, not strict):
  `{ mode: 'title'|'playing'|'gameover', score, lives, level, time, player:{x,y,w,h,facing,invuln}, items:[{type:'fish'|'yarn',x,y,w,h}], dogs:[{x,y,vx,vy,w,h,turnTimer}], rng }`
  *(v2 additions)*:
  - `mode` can also be `'win'`.
  - `items[].ttl` is the lifetime left in seconds, or `null` below level 10.
  - `dogs[0].sprint = { phase: 'roam'|'warn'|'charge', timer, dirX, dirY }` from level 7.
  - `goldenFish: {x,y,w,h,vx,vy,mode:'wander'|'flee',jinkTimer} | null`
  - `goldenTimer`: the countdown to the first spawn.
  - `banner: { text, timeLeft } | null`
  - `darkness`: a boolean, true from level 9.
  - `events`: an array of event names added during the last `update()` (see below).
- **Dog ramp**: after each score change, compute `level`. If `dogCountFor(level)` is greater than `dogs.length`, spawn a dog at a random screen edge at least 64 px from the player. Dog speed is `dogSpeedFor(level)`. When the level changes, existing dogs keep their direction and switch to the new speed.
- **Input object**: `{ up, down, left, right, start }` booleans. `start` is edge-triggered (it acts once per key press). Arrow keys and Space call `preventDefault` so the page does not scroll. *(v2: adds `mute`, edge-triggered on M. Mute is handled in `main.js` and the audio module. It is not part of the game state and never changes gameplay.)*
- **Sprites**: each sprite is a palette map (char -> color, `.` = transparent) plus an array of equal-length strings. The calico cat palette must include white (base), orange and black (patches), and a dark outline or eye color.
- **URL params**: `?seed=<int>` sets the RNG seed (default: time based). `?manual=1` turns off the automatic loop so tests advance time only through the hook. *(v2: `?level=<1-10>` makes rounds start at that level, with score `75 x (N - 1)`. The level's dogs, twists and banner apply right away. Invalid values are ignored.)*
- **Debug hook** (always present, harmless):
  ```
  window.__nightProwl = {
    getState(),               // returns a JSON-safe snapshot (no rng object)
    reset(seed?),             // back to title screen with a fresh seeded game
    start(),                  // same as pressing Enter on title/gameover
    step(frames=1, input={}), // advance N fixed steps with the given input, then render
    setState(patch),          // shallow-merge for tests (e.g. place player next to an item, set score)
    config                    // the config constants
  }
  ```
  Hook behavior (per REVIEW.md ruling 1):
  - `step(frames, input)` merges the scripted `input` with any keys physically held in the page, plus any pending Enter/Space press. Testers must release all keys (and not leave a start press pending) before steps that should use only scripted input.
  - Every hook method except `config` returns the new state snapshot (same shape as `getState()`).
  - `setState(patch)` ignores `seed`. Only `reset(seed)` reseeds the RNG.

  *(v2 hook additions)*:
  ```
    setLevel(n),              // playing mode only: set score to 75*(n-1) and apply the level change now
                              //   (dogs added, twists, banner, golden fish countdown); returns snapshot
    audioLog(),               // copy of the audio log: [{ sound, event, t, audible }]
    clearAudioLog(),          // empties the log
  ```
  - `getState()` also includes `goldenFish`, `goldenTimer`, `banner`, `darkness`, `dogs[].sprint`, `items[].ttl` and `audio: { unlocked, muted, musicPlaying }`.
  - `start()` and `step()` pass game events to the audio module just like the real loop, so `audioLog()` reflects hook-driven play.
  - `setState` can place or remove `goldenFish` and set `sprint` fields for targeted tests.
- *(v2)* **Events and audio log**:
  - At the start of each `update()`, `state.events` is cleared, and that update appends any of: `start`, `fish`, `yarn`, `hit`, `levelup`, `sprinterWarn`, `gameover`, `win`.
  - `startGame()` also appends `start`.
  - After each fixed step, `main.js` passes the events to `audio.handleEvent(name)`, which looks up `EVENT_SOUNDS` and plays each sound.
  - Every sound request is logged as `{ sound, event, t, audible }`. `audible` is `unlocked && !muted && contextOk`. The log keeps the last 200 entries.
  - Requests made before unlock are logged with `audible: false` and are not played.
- *(v2)* **Darkness rendering**:
  - It is drawn after the world and before the overlays: an almost-black layer (`#000` at 92% or more) covers the play area, with a clear circle of radius 64 px around the cat's center (a soft edge of 8 px or less is fine).
  - Drawn above it: the HUD, banner, "!" markers and the Golden Fish.
  - Darkness never changes game logic.

---

## 7. Acceptance criteria

Each item can be tested on its own. "Unit" = it can be checked with `npm test` (Node). "E2E" = it can be checked with Playwright (`npm run test:e2e`). The rest need a manual check or a screenshot.

v1 criteria that v2 changes are marked *(v2: ...)*. For v2 regression the amended wording applies, and the original wording stays as the v1 record.

### v1 criteria (AC 1-33)

**Run and setup**
1. Running `npm start` (or `node tools/serve.js`) from the project root serves the game at `http://localhost:8080`. Playing needs no `npm install` and no build step. Serving the folder with `python -m http.server 8080` also works.
2. `npm test` runs every unit test in `tests/unit/` with the Node built-in runner on Node 22+. All tests pass, and no packages need to be installed.
3. After `npm install` and `npx playwright install chromium`, `npm run test:e2e` starts the local server automatically, runs every spec in `tests/e2e/` in headless Chromium, and all specs pass.
4. Loading the page in a current desktop Chrome, Edge or Firefox shows no errors in the browser console and makes no network requests to other origins. Only local `.html`, `.css` and `.js` files are loaded. The E2E check listens for `console` errors, `pageerror` and requests.
5. `src/config.js`, `src/rng.js`, `src/collision.js`, `src/game.js` and `src/sprites.js` can each be imported in Node without errors (they do not touch the DOM).

**Screens and flow**
6. On load, the game is in `title` mode. The title screen shows the game name, the controls (Arrows/WASD) and a prompt to press Enter or Space.
7. Pressing Enter or Space on the title screen switches to `playing` mode with score 0, lives 3, level 1 and exactly 1 dog.
8. When lives reach 0, the mode becomes `gameover`. Player, items and dogs stop updating.
9. The game-over screen shows "GAME OVER", the final score (equal to `state.score`) and a restart prompt.
10. Pressing Enter or Space on the game-over screen starts a new round with score 0, lives 3, level 1, exactly 1 dog, the player back at the starting position, and items reset.

**Movement and controls**
11. Arrow keys and WASD both move the cat up, down, left and right (E2E with real key presses).
12. Diagonal movement is normalized: the distance covered per second when moving diagonally is within 1% of the distance when moving straight.
13. The player can never move outside the play area. After any input sequence, its bounding box stays inside the logical canvas, below the HUD strip.
14. The cat sprite faces the direction of its last horizontal movement.

**Collecting and scoring**
15. Overlapping a fish removes it and adds exactly 10 to the score. Overlapping a yarn ball removes it and adds exactly 25. *(v2: these values apply at levels 1-9. At level 10 see AC 42.)*
16. After an item is collected, a new item spawns, so the count on screen stays at the configured cap (for example 3). New items never spawn overlapping the player. *(v2: the cap is 3 at levels 1-9 and 2 at level 10. See AC 42.)*
17. With the same seed and the same input sequence, two runs give the same item positions, dog positions and score (deterministic). *(v2: extended by AC 48.)*

**Dogs, lives and difficulty**
18. Touching a dog while not invulnerable lowers lives by exactly 1. Cat-dog contact is measured on hitboxes shrunk by `CONFIG.HIT_INSET` on each side (12x12 contact boxes for the 16x16 sprites). Movement, bounds, item pickup and spawn distance use the full 16x16 boxes.
19. After a hit, the player is invulnerable for 1.5 s (±1 frame). Further contact with any dog in that window costs no life, and the cat sprite visibly blinks during it.
20. Dogs stay inside the play area and keep moving (their speed is never 0 while in `playing` mode). *(v2: the one exception is the sprinter during its 0.75 s `warn` phase, AC 38.)*
21. Level equals `1 + floor(score / 100)`, capped at 10, and is shown in the HUD. *(v2: replaced by AC 34, 75 points per level.)*
22. Dog speed goes up with level: `dogSpeedFor(N) > dogSpeedFor(N-1)` for N = 2..10, and every active dog moves at the current level's speed. *(v2: the sprinter while warning or charging is the exception, AC 38.)*
23. Dog count follows the level: exactly 1 dog at levels 1-2, exactly 2 at levels 3-5, and exactly 3 at levels 6-10. *(v2: replaced by AC 35, 4 dogs at levels 8-10.)*
24. Safe spawning: at the start of a round, the dog is at least 64 px (center to center) from the player. A dog added by the ramp appears at a screen edge, at least 64 px from the player.

**Visuals**
25. **The player cat is a calico.** Its sprite has a white base with orange and black patches. Checks: (a) the cat palette contains a white tone, an orange tone and a black or near-black tone. (b) White is the most common non-transparent, non-outline color in the cat sprite. (c) Orange and black each fill at least 10% of the cat's non-transparent pixels. (d) In a screenshot during play, the cat clearly reads as white with orange and black patches.
26. All game sprites (cat, fish, yarn, dog, HUD icons, tiles, moon) are defined in code as palette plus pixel data. The game loads no image files, and the only image files in the repository are under `docs/media/`.
27. Pixel art renders crisp: `imageSmoothingEnabled` is `false` on the drawing context, the canvas is scaled up by a whole number, and the CSS uses `image-rendering: pixelated`.
28. The scene uses a night palette: a dark blue or purple background, a moon, and garden details (grass, bushes or a fence).
29. The HUD shows the current score, lives and level during play, and these match `state.score`, `state.lives` and `state.level`.

**Testability**
30. `window.__nightProwl` exposes `getState`, `reset`, `start`, `step` and `setState`, and `config`, which work as described in section 6. *(v2: extended by AC 56.)*
31. With `?manual=1`, the game state does not change unless `step()` is called. With `?seed=N`, the RNG is seeded with N.

**Showcase**
32. `README.md` explains what the game is, the required Node version, how to run it, how to run the unit and E2E tests, and links to `docs/PLAN.md`, `docs/DEV_LOG.md`, `docs/REVIEW.md` and `docs/TEST_REPORT.md` as the agent-workflow showcase.
33. `README.md` embeds at least two screenshots (the title screen and gameplay with the calico cat, items and a dog on screen) and one short gameplay GIF. The GIF is 10 s or shorter, 5 MB or smaller, and shows collecting at least one item. All of them are stored in `docs/media/` and are produced by `npm run media`, which the Tester runs. *(v2: extended by AC 58.)*

### v2 criteria (AC 34-59)

**Pace and twist framework**
34. Level equals `min(10, 1 + floor(score / 75))` with `CONFIG.LEVEL_POINTS = 75`. Score 74 is level 1, 75 is level 2, 674 is level 9 and 675 is level 10. The HUD shows it. (Unit + E2E)
35. Dog count follows the level: exactly 1 dog at levels 1-2, 2 at levels 3-5, 3 at levels 6-7 and 4 at levels 8-10. The 4th dog follows the AC 24 spawn rule (screen edge, at least 64 px from the player). (Unit)
36. A pure `twistsFor(level)` returns `{ sprinter, fourthDog, darkness, vanishing, golden }`. Every flag is false below level 7, and they switch on at 7, 8, 9, 10 and 10 respectively, then stay on (they accumulate). At level 10 all are true. (Unit)
37. Banners: when a round first reaches level 7, 8, 9 or 10, `state.banner.text` is exactly `LEVEL 7: WATCH OUT, SPRINTER!`, `LEVEL 8: ANOTHER DOG!`, `LEVEL 9: LIGHTS OUT!` or `LEVEL 10: CATCH THE GOLDEN FISH!`. It stays for 2.5 s (±1 frame) and then becomes `null`. Levels 2-6 show no banner. Gameplay keeps running while the banner shows. If two levels are crossed in one frame, the banner of the higher level shows. The banner is drawn on the canvas, readable, and above the darkness. (Unit + screenshot)

**Sprinter (level 7+)**
38. From level 7, `dogs[0]` and only `dogs[0]` has a `sprint` cycle (below level 7 no dog has one). The cycle runs:
    - `roam` for a seeded random 4.0-6.0 s
    - `warn` for 0.75 s: speed 0, a "!" drawn above the dog, the `sprinterWarn` event fires once
    - `charge` for 1.0 s: a straight line toward the cat's center as it was when the charge began, at `1.6 x dogSpeedFor(level)`, using the level at the moment the charge starts (if the level rises during the warn or charge, the charge keeps that speed)
    - back to `roam` with a new random heading

    A charge ends early (going to `roam`) when the dog touches a wall. The first `warn` starts no earlier than the end of the level 7 banner. (Unit)
39. A charging or warning sprinter hits the cat under the normal AC 18-19 rules. The "!" marker is visible in a screenshot during `warn`, including at level 9+ in darkness. (Unit + E2E screenshot)

**Darkness (level 9+)**
40. From level 9, `state.darkness` is true (false below level 9). The darkness check uses two pixel samples in the same frame:
    - a play-area pixel at least 100 px from the cat's center, away from the HUD, banner, markers and Golden Fish, has every RGB channel ≤ 24
    - a play-area pixel within 32 px of the cat's center (not on a sprite) is within ±8 per channel of the same pixel rendered with darkness off

    "The same pixel with darkness off" is level 8 with the same state, set up with `setState` in manual mode. (E2E)
41. In darkness, the HUD (score, hearts, level, speaker icon), the banner, the sprinter "!" and the Golden Fish are still drawn at full brightness. Darkness changes only rendering: with the same seed and inputs, the `getState()` results are identical whether a level 9 run is rendered or not (for example, unit `update()` versus a hook-driven browser run). (Unit + E2E)

**Vanishing items (level 10)**
42. At level 10:
    - The item cap is 2.
    - Each new item has `ttl = 4.0` s, and items on screen when level 10 begins get a fresh `ttl = 4.0`.
    - An item blinks during its last 1.0 s.
    - When `ttl` reaches 0 the item is removed and, while fewer than 2 remain, replaced in the same update (spawn rules as in AC 16).
    - Collecting gives fish +20 and yarn +50.
    - Below level 10, items have `ttl = null`, never expire, and keep v1 values and a cap of 3.

    (Unit + E2E screenshot of the blink)

**Golden Fish and win**
43. `goldenFish` is `null` at every level from 1 to 9, and `mode` never becomes `win` below level 10. At level 10 the Golden Fish appears 2.0 s (±1 frame) after the level begins:
    - in the play area
    - at least 96 px (center to center) from the cat
    - not overlapping any dog

    There is never more than one. (Unit)
44. Golden Fish movement:
    - If the cat's center is within 80 px, it flees at exactly 72 px/s (`0.8 x PLAYER_SPEED`), heading directly away from the cat rotated by a jink of up to ±45°. The jink is re-rolled every 0.6-1.2 s (seeded).
    - Otherwise it wanders at 30 px/s.
    - Its speed never exceeds 72 px/s.
    - It always stays inside the play area. At a wall it slides along the wall rather than stopping, unless it is in a corner.

    (Unit)
45. Catching: when the cat's full 16x16 box overlaps the Golden Fish's box, the score rises by exactly 250, `mode` becomes `win`, the `win` event fires, and player, dogs, items and the fish stop updating. Pickups and the catch are resolved before dog hits in the same `update()`, so a catch and a dog contact on the same frame result in a win with no life lost. (Unit)
46. If the cat is hit (AC 18) while the Golden Fish is on screen, the cat loses exactly 1 life. In the same update the Golden Fish respawns at a new spot that meets the AC 43 rules. If the hit takes the last life, `mode` becomes `gameover`, not `win`. (Unit)
47. The win screen shows "YOU WIN!", the final score (equal to `state.score`), the lives left (equal to `state.lives`), the time as `m:ss` (from `state.time`, the play time since the round started) and a restart prompt. Enter or Space starts a new round with the same reset as AC 10. The title screen also shows "M: SOUND" and "CATCH THE GOLDEN FISH AT LEVEL 10". (E2E + screenshot)
48. Determinism covers v2: with the same seed and inputs, two runs from level 1 to a win (or to game over) give identical sprinter phase timings, item `ttl` values, Golden Fish positions, event lists and final score. (Unit)

**Sound**
49. All audio is synthesized with the Web Audio API at runtime. The repository has no audio files, the page makes no requests for audio files, and there are no `<audio>` or `<video>` elements. (E2E + file check)
50. Autoplay policy:
    - No AudioContext is created before the first `keydown` in the page (`state.audio.unlocked === false` until then), and loading shows no audio warnings or errors in the console.
    - The first `keydown` unlocks audio before the game handles that key, so a round started by that first Enter has an audible `meow` in the log.
    - After unlock, the music loop runs in `title` and `playing` modes (`musicPlaying === true`).

    (Unit with fake + E2E)
51. The event-to-sound mapping in `src/sounds.js` matches the section 4 table exactly. Through `audioLog()` (E2E) and the fake context (unit):
    - starting a round logs `meow`
    - a fish logs `blip`
    - a yarn logs `sparkle`
    - a hit logs `woof` and `hiss`
    - each level-up to levels 2-10 logs `levelup` exactly once
    - a sprinter warning logs `alert`
    - game over logs `gameover`
    - a win logs `fanfare` and `purr`

    Each game event produces each mapped sound exactly once.
52. Cat sounds exist as separate recipes. `meow` has a pitch glide (its frequency curve goes up and then down), `hiss` is made from noise, and `purr` contains a low-frequency pulse (25 Hz or less) lasting at least 0.5 s. All recipes are valid: frequencies 20-12000 Hz, durations > 0, and every sound effect lasts 2.5 s or less. A Reviewer listen check confirms they sound like a cat meow, hiss and purr. (Unit + manual)
53. Music:
    - It is defined as note data in `src/sounds.js`: a loop of 8 bars and at least 2 voices.
    - It loops without a gap (the next loop is scheduled before the current one ends).
    - It runs in `title` and `playing` modes, stops when the mode becomes `gameover` or `win`, and starts again with a new round.
    - The music gain is at most 0.5 x the effects gain.

    (Unit with fake + E2E state)
54. Mute:
    - Pressing M toggles `state.audio.muted` in every mode. While muted, the master gain is 0 and new log entries have `audible: false`.
    - The HUD speaker icon (`speakerOn` / `speakerOff` sprites) matches `muted` in screenshots.
    - M never changes score, lives, positions or mode.
    - Mute is not saved across page reloads.

    (Unit + E2E)
55. Audio robustness and testability:
    - `src/sounds.js` imports in Node with no errors.
    - `src/audio.js` imports in Node with no global `AudioContext` and works with an injected fake.
    - If creating the AudioContext throws, or it is missing, the game still runs with no console errors, `audioLog()` still records requests (with `audible: false`), and gameplay is identical.

    (Unit)

**Testability and showcase**
56. The hook adds `setLevel(n)`, `audioLog()` and `clearAudioLog()` as described in section 6. `getState()` includes `goldenFish`, `goldenTimer`, `banner`, `darkness`, `dogs[].sprint`, `items[].ttl` and `audio`. `?level=N` (1-10) makes rounds start at level N with score `75 x (N-1)`, the matching dog count, twists and banner. Invalid values fall back to level 1. (E2E)
57. All new on-screen text (banners, win screen, title additions) uses the pixel font, and every character used (for example `: , !` and digits) has a glyph. No character renders as blank or as a placeholder. (Unit: every character in the fixed strings has a glyph. Screenshot check.)
58. `README.md` is updated for v2:
    - the goal, the twist table, the controls including M, the sound note (audio starts after the first key press)
    - a player-facing "jump to the finale" note with the `?level=10` link
    - at least two new screenshots, captured by the Tester with `npm run media`, stored in `docs/media/` and embedded: (a) level 9 or 10 in darkness with the Golden Fish or a sprinter "!" visible, and (b) the win screen
    - a re-recorded gameplay GIF that shows the Golden Fish chase at level 10 (the cat chasing the fleeing fish, ideally ending in the catch). It replaces the v1 GIF in the README, and the AC 33 limits still apply (10 s or less, 5 MB or less)
    - the v1 screenshots stay valid or are refreshed
59. Pace check: with seed 42, a scripted "greedy collector" test drives the game only through `step()` with movement input. It always heads for the nearest item, then for the Golden Fish, and keeps the cat permanently invulnerable via `setState` so dogs cannot end the run. It reaches level 10 within 30-150 s of game time (`state.time`) and wins within 240 s. (Unit or E2E. If it fails, the Developer tunes `LEVEL_POINTS`, the Golden Fish speeds or the item cap and records the change in DEV_LOG.)

---

## 8. Milestones and task breakdown (Developer)

Each milestone goes through the full loop: implement, log in `DEV_LOG.md`, review in `REVIEW.md`, then test in `TEST_REPORT.md`. Keep each milestone small enough to review in one pass.

### v1 milestones (M1-M5) - all APPROVED and tested READY

### M1: Scaffold and loop (AC 1, 2, 5-partial, 27, 31-partial)
- T1.1 `package.json` (`"type":"module"`, `"engines": {"node": ">=22"}`, scripts `start: node tools/serve.js` and `test: node --test "tests/unit/*.test.js"`).
- T1.2 `tools/serve.js`: a zero-dependency static server with the correct MIME types (`.js` as `text/javascript`) and port 8080.
- T1.3 `index.html` and `style.css`: a centered 320x240 canvas scaled 3x, a dark page, pixelated rendering.
- T1.4 `src/config.js` and `src/rng.js` (mulberry32), plus `tests/unit/rng.test.js` (determinism, value range).
- T1.5 `src/main.js`: fixed-timestep loop, reads `?seed` and `?manual`, clears the screen to the night background color.

### M2: Core logic, player, items, test harness (AC 3, 4, 5, 6, 7, 11-17, 30, 31)
- T2.1 `src/collision.js`: `rectsOverlap` and clamp helpers, plus `tests/unit/collision.test.js`.
- T2.2 `src/game.js`: `createGame(seed)`, the mode state machine (title, playing, gameover), player movement with normalization and clamping, item spawning and collecting, scoring.
- T2.3 `src/input.js`: keyboard mapping (arrows, WASD, Enter/Space edge-triggered). Prevent page scrolling from arrow keys and Space.
- T2.4 The `window.__nightProwl` hook in `main.js`.
- T2.5 `tests/unit/game.test.js`: movement, bounds, collecting, scoring, determinism.
- T2.6 Playwright setup: add `@playwright/test` as a devDependency, add `playwright.config.js` (Chromium only, `webServer` runs `node tools/serve.js`, `baseURL` is `http://localhost:8080`), add the `test:e2e: playwright test` script, and add `tests/e2e/smoke.spec.js` (page loads, no console errors or external requests, hook present, title mode). The Tester extends the E2E specs after that.
- Temporary placeholder rectangles for rendering are fine in this milestone.

Sequencing note (REVIEW.md ruling 1): dogs arrive in M3, so in M2 AC 7 is verified without its "exactly 1 dog" part and AC 17 without its "dog positions" part. Those parts are verified in M3.

### M3: Dogs, lives, difficulty, game over (AC 7-dog part, 8, 9-logic, 10, 17-dog part, 18-24)
- T3.1 Dogs: roaming with wall bounce and random direction changes (seeded RNG).
- T3.2 `levelFor(score)`, `dogSpeedFor(level)` and `dogCountFor(level)`. Spawn ramp dogs at the screen edge away from the player.
- T3.3 Lives, 1.5 s invulnerability, the gameover change, restart reset, a safe spawn distance at round start.
- T3.4 Add tests for all of the above to `tests/unit/game.test.js`.

### M4: Pixel art, rendering and screens (AC 6, 9, 14, 19-visual, 25-29)
- T4.1 `src/sprites.js`: palettes and pixel rows for the calico cat (at least a 16x16 standing frame, 2 walk frames optional), fish, yarn, dog, heart icon, grass, bush and fence tiles, and the moon.
- T4.2 `tests/unit/sprites.test.js`: all rows have equal length, every char is in the palette, and the calico check (AC 25 a-c).
- T4.3 `src/render.js`: pre-render sprites to offscreen canvases, then draw the background, items, dogs, the cat (flipped by facing, blinking while invulnerable) and the HUD.
- T4.4 Title and game-over screen rendering, with a simple pixel font or `monospace` `fillText` at whole-number positions.

### M5: Polish, README and showcase media (AC 4, 32, 33, plus a full regression)
- T5.1 Tune speeds, spawn caps and the ramp so a typical first round lasts about 30-90 s.
- T5.2 (Developer) `README.md` with run and test instructions, the Node version, links to the docs, and placeholders for the media.
- T5.3 (Developer) The `tools/capture-media.js` skeleton plus the `media` script, and `gifenc` + `pngjs` as devDependencies.
- T5.4 Final pass: no console errors, no leftover debug logging. Make sure `DEV_LOG.md` covers every task.
- T5.5 (Tester) Write `tests/e2e/gameplay.spec.js` and run the full regression against all 33 acceptance criteria. Run `npm run media` with a fixed seed to capture the screenshots and GIF into `docs/media/`, and check that the README shows them (AC 33).

### v2 milestones (M6-M9)

Order rationale:
- M6 builds the logic that everything else depends on: the pace, the twist framework, the event list and the hook extensions.
- M7 completes the game loop up to the win.
- M8 adds sound. It plugs into the events from M6 and M7, so it can be built and tested last without touching game logic.
- M9 tunes the game, updates the showcase and runs the full regression.

Keep the v1 unit and E2E tests green at every milestone. Update tests whose expectations change because of the amended ACs (15, 16, 20-23) in the same milestone, and record that in DEV_LOG.

### M6: Pace, twist framework, sprinter and 4th dog (AC 34-39, 56, 57-partial; amended 20-23)
- T6.1 `config.js`: `LEVEL_POINTS: 75`. Add `{ level: 8, count: 4 }` to `DOG_COUNTS`. Add a `TWISTS` block (levels for each twist), `BANNER_TIME: 2.5`, `BANNERS` texts, and `SPRINTER` (`INTERVAL_MIN 4`, `INTERVAL_MAX 6`, `WARN_TIME 0.75`, `CHARGE_TIME 1.0`, `CHARGE_SPEED_MULT 1.6`).
- T6.2 `game.js`: `twistsFor(level)`, `bannerFor(level)`, banner state and countdown, `state.events` (clear at the start of each update, plus `start`, `fish`, `yarn`, `hit`, `levelup` and `gameover` now; the rest come later), the sprinter cycle on `dogs[0]` with the wall-stop rule, and `sprinterWarn`.
- T6.3 `main.js`: the `?level=N` param, the `setLevel(n)` hook, and the new `getState` fields (`banner`, `dogs[].sprint`; the others are `null` or `false` until M7 and M8).
- T6.4 `sprites.js` + `render.js`: the "!" marker sprite, banner rendering (a centered pixel-font text on a dark strip), and any missing font glyphs (`: , !`).
- T6.5 Unit tests in `tests/unit/twists.test.js`: the level formula boundaries, dog counts, `twistsFor`, banner text and timing, sprinter phases and timings, the wall stop, and events. Update `game.test.js` for 75-point levels.
- T6.6 (Tester) `tests/e2e/twists.spec.js` (banners, "!" screenshot, 4th dog at level 8 via `setLevel`). Regression of the v1 E2E suite with the amended ACs.

### M7: Darkness, vanishing items, Golden Fish and win (AC 40-48, 57; amended 15, 16)
- T7.1 `config.js`: `DARKNESS` (`LEVEL 9`, `VISION_RADIUS 64`, `ALPHA 0.92`), `VANISH` (`LEVEL 10`, `ITEM_CAP 2`, `ITEM_TTL 4.0`, `BLINK_LAST 1.0`, `POINTS_MULT 2`), and `GOLDEN` (`SIZE 12`, `SPAWN_DELAY 2.0`, `SPAWN_MIN_DIST 96`, `WANDER_SPEED 30`, `FLEE_RADIUS 80`, `FLEE_SPEED 72`, `JINK_MIN 0.6`, `JINK_MAX 1.2`, `JINK_DEG 45`, `POINTS 250`).
- T7.2 `game.js`: `state.darkness`, item `ttl` and expiry with replacement, level-10 points, the Golden Fish timer, spawn, wander, flee with jinks and wall sliding, escape on hit, catch -> `win` (+ the `win` event), and the update order (move -> pickups/catch -> dog hits).
- T7.3 `render.js`: the darkness mask with overlays drawn on top, item blink, the Golden Fish sprite (gold palette, shimmer), the win screen (`YOU WIN!`, score, lives, `m:ss` time, prompt), and the title-screen additions.
- T7.4 Unit tests in `tests/unit/golden.test.js` and `twists.test.js`: darkness flag, ttl and expiry, level-10 points and cap, Golden Fish rules (AC 43-46), win stop, restart from `win`, and determinism to a win (AC 48).
- T7.5 (Tester) `tests/e2e/win.spec.js` and darkness pixel checks in `twists.spec.js` (AC 40-41), plus win-screen and blink screenshots.

### M8: Sound and music (AC 49-55, 54 HUD icon)
- T8.1 `src/sounds.js` (pure):
  - `SOUNDS` recipes: `meow`, `hiss`, `purr`, `blip`, `sparkle`, `woof`, `levelup`, `alert`, `gameover`, `fanfare`
  - `EVENT_SOUNDS` mapping (section 4 table)
  - `MUSIC` loop data (about 84 BPM, 8 bars, bass + melody)
  - `MUSIC_GAIN` and `SFX_GAIN`
- T8.2 `src/audio.js`:
  - `createAudio({ createContext })`
  - `unlock()`, which creates the context and the master/music/sfx gains
  - `handleEvent(name)`, `play(sound)` and `toggleMute()`
  - `startMusic()` / `stopMusic()` with lookahead scheduling
  - `log`, capped at 200 entries
  - a no-op fallback when the context is missing or throws
- T8.3 `input.js`: M edge-triggered `mute`. `main.js`:
  - unlock on the first keydown, before the game handles the key
  - pass `state.events` to the audio module after each fixed step, including hook-driven steps
  - start and stop music when the mode changes
  - hook `audioLog()` / `clearAudioLog()` and `getState().audio`
- T8.4 `sprites.js` + `render.js`: the `speakerOn` / `speakerOff` HUD icons.
- T8.5 Unit tests:
  - `tests/unit/helpers/fake-audio.js`
  - `sounds.test.js`: recipe validity, mapping completeness, cat-sound shape (AC 52), music data
  - `audio.test.js`: unlock, logging, mute gain, music start/stop, the failure fallback
  - `input.test.js`: the M key
- T8.6 (Tester) `tests/e2e/audio.spec.js`:
  - no context before the first key
  - unlock on Enter with an audible meow
  - the per-event log via hook-driven scenarios
  - M toggling and the HUD icon screenshot
  - no audio requests or elements
  - no console errors

  Plus a short manual listen check of the cat sounds and music, noted in TEST_REPORT (the Reviewer also listens, AC 52).

### M9: v2 tuning, showcase and full regression (AC 58, 59, all ACs 1-59)
- T9.1 Write the greedy-collector pace test (AC 59) and tune `LEVEL_POINTS`, Golden Fish speeds or the item cap only if it fails. Record the numbers in DEV_LOG.
- T9.2 (Developer) README v2 section: goal, twist table, controls with M, the sound note, a "jump to the finale" note with the `?level=10` link, and media placeholders. Extend `tools/capture-media.js` for the new shots (level 9/10 darkness with the Golden Fish or a "!", and the win screen) and for a re-recorded GIF of the level-10 Golden Fish chase (seeded and scripted through the hook, ideally ending in the catch, 10 s or less, 5 MB or less).
- T9.3 Final pass: no console errors or warnings, no leftover debug logging, and DEV_LOG covers T6.1-T9.3.
- T9.4 (Tester) Run `npm run media` (seed fixed) to capture the two new screenshots and re-record the GIF as a Golden Fish chase. Check that the README shows them and the `?level=10` note (AC 58), and that the GIF meets the size and length limits. Run the full regression of AC 1-59, with the amended v1 ACs. TEST_REPORT gets a v2 section that maps each AC 34-59 to its tests, and states the verdict.

---

## 9. Risks and open questions

**Risks (v1)**
- *ES modules over `file://`*: double-clicking `index.html` will not work. Mitigation: `npm start`, the Python fallback, clear README instructions, and an on-page hint in `<noscript>`.
- *Pixel-art quality*: hand-written pixel strings can look rough. Mitigation: keep sprites at 16x16, use a small, strict palette, and have the Reviewer check a screenshot.
- *Calico readability at small size*: patches can blur into noise. Mitigation: use 2-3 large solid patches (orange on the head or back, black on the back or tail) on a mostly white body, plus a dark outline.
- *Dogs only might feel thin*: with one hazard type, the challenge comes from speed and count. Mitigation: tune in T5.1. Flashlight beams are the first item on the "Later" list. *(v2 addresses this with the twists.)*
- *Flaky browser tests*: real-time loops are not deterministic. Mitigation: `?manual=1` plus `step()` and a fixed seed make the Playwright tests deterministic. Real-key E2E checks (AC 11) only check direction of movement, not exact distances.
- *Playwright install size*: about 150 MB for Chromium. This only affects the Tester and is not needed to play. Mitigation: Chromium only, documented in the README.
- *GIF size*: a GIF at full 960x720 size can be large. Mitigation: capture at 320x240 or 640x480, about 10-15 fps, 10 s or less, and a limited palette (AC 33 caps it at 5 MB).
- *Node version*: glob patterns in `node --test` need Node 22+. This is stated in `engines` and in the README.

**Risks (v2)**
- *Level 10 may be too hard* (darkness, 4 fast dogs, a sprinter and items that vanish, all at once). Mitigation:
  - the Golden Fish and the "!" are drawn above the darkness, and the vision radius is a tuning knob
  - the Golden Fish is slower than the cat
  - AC 59 checks pace only, so difficulty is tuned in T9.1 by playtest
  - a human playtest note goes in TEST_REPORT
- *Synthesized cat sounds may not read as "cat"*. Mitigation: a pitch glide with a filter sweep for the meow, filtered noise for the hiss, and a Reviewer listen check (AC 52). This is the one partly subjective criterion.
- *Autoplay and headless audio*: headless Chromium has Web Audio, but timing and output cannot be heard. Mitigation: tests check the audio log and the fake context, not sound output. Playwright E2E use real key presses for unlock.
- *Audio timing drift or music gaps*: scheduling on `setTimeout` alone can stutter. Mitigation: lookahead scheduling against `AudioContext.currentTime` (the standard "two clocks" pattern).
- *Amended v1 ACs may break existing tests*. Mitigation: update those tests in the same milestone as the change (M6/M7) and list every changed expectation in DEV_LOG so the Reviewer can trace it.
- *Pixel font coverage*: banners need `:`, `,` and `!`. Mitigation: AC 57 and T6.4.

**Open questions (v1, resolved)**
1. Setting: garden or rooftop? **Resolved: garden.**
2. Hazards for v1? **Resolved: dog only.** Flashlight beams move to "Later". The difficulty ramp adds dogs at levels 3 and 6 and raises speed with each level.
3. Playwright for browser checks? **Resolved: approved as a devDependency.** It is the official browser-test tool (`tests/e2e/`, `npm run test:e2e`).
4. README media? **Resolved: yes.** The Tester captures screenshots and a short GIF into `docs/media/` (M5, AC 33).

**Open questions (v2, resolved; the user approved the v2 plan)**
1. Re-record the README GIF? **Resolved: yes.** The GIF is re-recorded to show the level-10 Golden Fish chase, and the two new screenshots (darkness, win screen) are added too (AC 58, T9.2, T9.4).
2. Mention `?level=N` to players? **Resolved: yes.** The README has a "jump to the finale" note with `?level=10` (AC 58, T9.2).

No open questions remain.
