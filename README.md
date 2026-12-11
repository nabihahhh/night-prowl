# Night Prowl

A small top-down pixel-art arcade game that runs in a desktop browser. You are a **calico cat** sneaking through a moonlit garden at night: collect fish (+10) and balls of yarn (+25), and stay away from the roaming dogs. Every 75 points the level goes up, the dogs get faster, and more of them join (2 dogs from level 3, 3 from level 6, 4 from level 8). From level 7 one dog becomes a sprinter that charges after a "!" warning. Three hits and the round is over.

No framework, no build step, no image files: every sprite is defined in code as a palette plus rows of pixels and drawn on an HTML5 canvas.

![Title screen](docs/media/title.png)

![Gameplay: the calico cat, items and a dog](docs/media/gameplay.png)

![Gameplay GIF](docs/media/gameplay.gif)

> The screenshots and the GIF are produced by `npm run media` (see below) and are stored in `docs/media/`. They are README media only; the game itself never loads them.

## Requirements

- **Node.js 22 or newer** (for the local server and the tests). Check with `node --version`.
- A current desktop browser (Chrome, Edge or Firefox).

Playing needs **no `npm install`**.

## Run the game

```
npm start
```

Then open <http://localhost:8080>. (`npm start` runs `node tools/serve.js`, a tiny zero-dependency static server.)

Fallback without Node: `python -m http.server 8080` from the project folder.

Opening `index.html` by double-click does **not** work, because browsers do not load ES modules over `file://`.

### Controls

| Key | Action |
|---|---|
| Arrow keys or WASD | Move (8 directions) |
| Enter or Space | Start / play again |

### URL options (for testing and bug reports)

- `?seed=42`: fixed random seed, so item and dog positions repeat exactly.
- `?manual=1`: no automatic game loop; time only advances through the debug hook (`window.__nightProwl.step()`).

## Tests

Unit tests (pure game logic, Node built-in test runner, nothing to install):

```
npm test
```

Browser tests (Playwright, headless Chromium):

```
npm install
npx playwright install chromium
npm run test:e2e
```

`npm run test:e2e` starts the local server by itself. Chromium is about 150 MB and is only needed for testing, not for playing.

README media (screenshots + GIF into `docs/media/`, fixed seed):

```
npm run media
```

## How it is built

- `src/game.js`, `src/rng.js`, `src/collision.js`, `src/config.js`, `src/sprites.js`: pure logic and data, no DOM, imported directly by the Node unit tests.
- `src/input.js`, `src/render.js`, `src/main.js`: keyboard, canvas drawing and the fixed-timestep loop (60 steps per second).
- The logical canvas is 320x240, scaled up 3x with `image-rendering: pixelated` and `imageSmoothingEnabled = false`.
- A seeded RNG (mulberry32) and the `window.__nightProwl` hook (`getState`, `reset`, `start`, `step`, `setState`, `config`) make the browser tests deterministic.

## The agent-team workflow

This game was built by an AI agent team working in a fixed loop: **planner -> developer -> reviewer -> tester**. Each step leaves a document behind:

| Document | Written by | What it shows |
|---|---|---|
| [docs/PLAN.md](docs/PLAN.md) | Planner | Scope, user scenarios, 33 numbered acceptance criteria, milestones |
| [docs/DEV_LOG.md](docs/DEV_LOG.md) | Developer | One entry per milestone: what was built, decisions, how to verify |
| [docs/REVIEW.md](docs/REVIEW.md) | Reviewer | Review of each milestone against the plan: APPROVED / CHANGES REQUESTED, with findings |
| [docs/TEST_REPORT.md](docs/TEST_REPORT.md) | Tester | Unit and Playwright results mapped to the acceptance criteria |
