<p align="center">
  <img src="assets/title/claw-survival-title-hd.png" alt="Claw Survival: one island, one seat on the boat." width="640">
</p>

<p align="center">
  A browser-based, top-down pixel-art survival roguelike for one to six players.<br>
  <a href="https://brandocorti.github.io/Claw-Survival/"><b>Play it in the browser</b></a> ·
  <a href="docs/Claw_Survival_Report.pdf">Project report (PDF)</a> ·
  <a href="docs/prompt-log.md">Prompt log</a>
</p>

Castaways wash up on a tropical island, survive five timed rounds of crabs, coconuts, skeleton
pirates and tiki spirits, level up through ability cards, buy random buffs from a salesman and face
the **Crab Emperor**. Online, two to six players each play their own island, curse each other
through their level-up cards, get one comeback chance in the **Gulag**, and the survivors meet in a
final **PvP** fight for the only seat on the rescue boat.

Project for the **Generative AI and Language Models** course (UPM, 2026/27, Group 1). The game was
built in about two weeks mainly with [Claude Code](https://docs.claude.com/en/docs/claude-code/overview);
every meaningful prompt is logged in [`docs/prompt-log.md`](docs/prompt-log.md) and every substantial
change in [`docs/changelog.md`](docs/changelog.md). The full write-up is in the
[project report](docs/Claw_Survival_Report.pdf).

<p align="center">
  <img src="production/qa/evidence/2026-12-02-17-45-21_menu-title-image.png" alt="The start menu" width="32%">
  <img src="production/qa/evidence/2026-11-25-20-27-33_gfx-m1-fight.png" alt="A fight on the island" width="32%">
  <img src="production/qa/evidence/2026-11-27-15-29-31_new-boss-intro-1_5s.png" alt="The Crab Emperor entrance" width="32%">
</p>

## The game

- **A match is 300 seconds**, split into five 60-second rounds. Enemies spawn just off screen at a
  growing rate (capped at 150 alive); defeated enemies drop XP gems, coins and, rarely, hearts.
- **Combat:** move with WASD, the slingshot **fires by itself** at the nearest enemy in sight, and
  Space is a dodge roll with brief invulnerability. A volcano erupts every 38 s from round 2.
- **Enemies:** crabs, rolling coconuts that explode, skeleton pirates, tiki spirits that fire bullet
  rings, the **Crab King** (mini-boss, end of round 3) and the **Crab Emperor** (final boss, with an
  entrance cutscene and a faster second phase).
- **Cards:** every level-up offers three cards from 11 stackable abilities, and timed buff pickups
  add Double XP, Total shield, 4-way fire, Lifesteal, Thorns and Homing shots.
- **Salesman:** press E next to him to spend coins on a random ability. He leaves when the waves
  end, so the boss duel stays one against one.
- **Solo:** beat the Crab Emperor to win; lose all hearts to lose.

### Online (2 to 6 players)

- The host creates a room and shares a four-letter code or a `?room=CODE` link; bots can fill seats.
- **One island per player,** each with its own enemies and clock. A card choice or the shop freezes
  only your island, so players can be in different rounds at the same time.
- **Nine curses** (Heavy Sand, Dizzy Compass, Cursed Mist, Rum Sway, Lag Hex, Cursed Blink, Ambush
  Horn, Soggy Sling, Thief Gull) can appear among your cards and land on a rival's island.
- **Gulag:** a first death sends you to a stone pit for a 1v1 duel (or a 30-second survival
  challenge when alone); the winner returns to their island with half health, once per match.
- **Spectating:** players who are out watch the others (Q / E to switch).
- **Final PvP:** when every run is over, two or more boss survivors fight on a sunset beach with the
  builds they earned. A single survivor wins outright; if nobody beat the boss, the longest survivor wins.

## Run it

**Easiest:** open <https://brandocorti.github.io/Claw-Survival/>. Solo play runs entirely in the page;
*Play online* connects to the game server hosted on Render.

**Locally:** you need **Node.js 22 or newer** ([nodejs.org](https://nodejs.org), LTS) and a modern
browser. New to this? [`HOW_TO_PLAY.txt`](HOW_TO_PLAY.txt) is a step-by-step guide for Windows, macOS and Linux.

```bash
git clone https://github.com/brandocorti/Claw-Survival.git
cd Claw-Survival
npm install          # once
npm run dev          # then open http://localhost:5173
```

```bash
npm test             # test suite (Vitest)
npm run smoke        # tests + production build into dist/
```

### Play online with friends

- **Same Wi-Fi:** `npm run dev:all` starts server and client; the others open the "Network" address
  Vite prints.
- **Any network:** install [`cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)
  once (macOS: `brew install cloudflared`, Windows: `winget install Cloudflare.cloudflared`, no
  account needed), then run `npm run online`. It starts server, client and a Cloudflare tunnel and
  prints a public `https://….trycloudflare.com` link. Send it to the others, pick **Play online**,
  and have one player create a room while the rest join with the code. Your computer is the server,
  so keep it awake; the link changes every time you restart.
- **Server only:** `npm run server` (port 2567, or `PORT`). The client finds it through
  `VITE_SERVER_URL` or the `/colyseus` proxy path on its own host.

### Controls

| Input | Action |
|---|---|
| WASD / arrows | Move (the slingshot fires by itself) |
| Space | Dodge roll |
| E | Talk to the salesman (gold dot on the minimap) |
| Mouse or 1 / 2 / 3 | Pick a card; 1–5 to choose a curse target |
| Esc | Pause menu and settings |
| Q / E (when out) | Watch the previous / next player |
| R / M (after a run) | Play again / back to menu |
| F9 (dev) | Save a screenshot to `production/qa/evidence/` |

### Developer URL flags

Add them to the URL; they skip the start menu.

| Flag | Effect |
|---|---|
| `?fast` | 100 s match (20 s rounds); also for online rooms |
| `?round=N`, `?boss`, `?cards=N` | Start at round N, at the final boss, or with N cards to pick |
| `?tough`, `?bosshp=X` | 10 hearts; multiply the boss's health |
| `?seed=N` | Fixed random seed (same spawns every run) |
| `?pickup`, `?arena=gulag\|pvp` | Start with a buff pickup; preview the Gulag or PvP arena solo |
| `?classic`, `?gfx=…` | Old graphics, or individual upgrades, for comparison |
| `?online`, `?room=CODE` | Open the online lobby (with the code filled in) |
| `?bots=N`, `?botsTough` | Add N test bots; bots take no damage from enemies |
| `?capture&script` | Frame-stepped deterministic capture for screenshots |

Example: <http://localhost:5173/?fast&round=3&tough> shows the Crab King within seconds.

## How it works

The rules live in one place: a single self-contained simulation decides everything (movement,
shots, damage, waves, cards, curses, the Gulag and PvP). It never draws anything and never touches
the network, so it runs anywhere.

- **A fixed heartbeat:** 60 steps per second. The same inputs and the same random seed always
  produce the same game.
- **Solo:** the simulation runs in the browser and the Phaser client draws its state.
- **Online:** the same simulation runs on an authoritative [Colyseus](https://colyseus.io) server,
  the only judge of what happens. Browsers send key presses and receive 20 updates per second of
  their own island; they move your own character immediately and let the server correct it.

Because the rules do not depend on graphics or networking they can be checked automatically: the
test suite covers the rules, the networking and the art, including tests that play against a real
server. Every push to `main` runs the tests before the game is published to GitHub Pages.

```
src/shared/   game rules: pure JavaScript, no Phaser (runs in the browser and on the server)
  config.js     every tuning value (speeds, enemy stats, rounds, XP curve)
  sim/          the simulation: world.js runs one fixed 60 Hz tick
  content/      enemies, abilities, curses and arenas
src/client/   Phaser: scenes, sprites, HUD, effects, input
src/server/   Colyseus game server (rooms, lobby, spectating)
tests/        Vitest unit and integration tests
design/       game brief (the design record)
docs/         report, prompt log, changelog, deployment plan
.claude/      Claude Code Game Studios framework (agents, skills, hooks)
```

Developer guide (how to add an enemy, a tile, an arena, a rule): [`src/README.md`](src/README.md).

## Built with generative AI

| What | Tool |
|---|---|
| Code, tests, in-game art (drawn by code), prompt and changelog entries | Claude Code, inside the Claude Code Game Studios framework |
| Art review and the graphics prompt | Claude (claude.ai) |
| One feature set (timed buffs and hazards) | Antigravity with Gemini models |
| Title logo | Google Gemini ([`assets/title/`](assets/title/README.md)) |
| Crab Emperor entrance animation | Generative AI tools |
| Music (three tracks) | Suno and a Google generative AI product ([`assets/audio/`](assets/audio/README.md)) |

People chose the concept and rules, approved every plan and found the serious bugs by playing.
How the work was split, which prompts worked, what the models got wrong and how we handled it is
told in sections 3 and 5 of the [report](docs/Claw_Survival_Report.pdf).

## Team (Group 1)

Brando Corti · Oscar Cuevas Martínez · Lorenzo Danese · Daniel Di Stefano · Davide Ermellino ·
Alvaro Feher Argullos · Shiva Gupta · Mario Gutiérrez Delgado · Esteban Moreno Mendoza · Archil Nadaraia

## Contributing

1. Pull, then `npm install` (dependencies may have changed).
2. Run `npm run smoke` before you push: tests and build must pass.
3. Write a [`docs/changelog.md`](docs/changelog.md) entry for every substantial change and a
   [`docs/prompt-log.md`](docs/prompt-log.md) entry for every meaningful prompt. Rules: [`CLAUDE.md`](CLAUDE.md), section 5.
4. Never commit API keys (`.env` is git-ignored).

Using Claude Code? Start it in the repo root so the team rules (`CLAUDE.md`) and the framework in
`.claude/` load.

## Credits and licences

- Game code: MIT, see [`LICENSE`](LICENSE).
- [Claude Code Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) framework
  (`.claude/`, `CHANGELOG.md`, `UPGRADING.md`): MIT, see
  [`licenses/claude-code-game-studios.LICENSE`](licenses/claude-code-game-studios.LICENSE).
  The root `CHANGELOG.md` is the framework's; **ours is [`docs/changelog.md`](docs/changelog.md)**.
- [Phaser 3](https://phaser.io) and [Colyseus](https://colyseus.io): MIT.
- Sprites, tiles, icons and effects are drawn by code from small pixel grids, so they need no
  external licence. The title logo comes from Google Gemini (Google does not claim ownership of
  Gemini-generated content); the music comes from Suno's free plan, which allows non-commercial use only.
