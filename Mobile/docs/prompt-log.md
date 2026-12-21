# Prompt log

The history of our **prompts**: one entry per meaningful prompt or iteration (format and
rules: `CLAUDE.md`, section 5). The history of the **product** is in
[`changelog.md`](changelog.md). Newest entries at the bottom.

---

### [Whole game] Initial game spec and build plan — 2026-11-18 — Esteban
- **Goal:** get an AI coding agent to plan and build a multiplayer pixel-art island roguelike
  step by step, keeping it runnable in the browser after every step.
- **Tool/model:** Claude Code (desktop app), model Claude Opus 5.5, running inside the
  Claude Code Game Studios framework v1.3.0 (agents, skills, hooks).
- **Prompt:** [`prompts/game-prompt-v1.md`](../prompts/game-prompt-v1.md) (full text, about 210 lines).
  Techniques used:
  - **Role:** "You are acting as the lead game developer on a student team project."
  - **Structured context** in 10 numbered sections: concept, tech stack, art direction,
    controls, special rules, GenAI components, multiplayer, audio, milestones, quality bar.
  - **Hard constraints** stated as numbers so they can be checked: 480×270 base resolution,
    integer scaling, 60 FPS with 6 players and about 150 enemies, AI fallback within 1.5 s.
  - **Step-by-step decomposition:** 12 ordered milestones, built one per `/next` command.
  - **Interaction protocol:** custom commands (`/start`, `/next`, `/status`, `/explain`) and a
    required output format for every reply ("How to test").
  - **Plan first, then wait for approval:** "Then wait for me to say 'go' before coding."
- **Result:** the agent replied to `/start` with a stack choice (Phaser 3 + Vite, Colyseus for
  multiplayer), a folder layout and a 12-step test plan. Its key design decision: put the game
  rules in plain JavaScript (`src/shared`) so the same code runs in the browser now and on the
  server in milestone 5. After "go" it built milestone 1 ([changelog](changelog.md)).
- **Problem found:** the prompt asked for every file in full in the chat reply, which for
  30+ files would bury the useful information. The agent raised this itself and asked.
- **Change made and why:** see the next entry.

### [Workflow] Write code to files, not to the chat — 2026-11-18 — Esteban
- **Goal:** keep replies readable while the code base grows.
- **Tool/model:** Claude Code, Claude Opus 5.5.
- **Prompt:** "Do it in files and go"
- **Result:** from milestone 1 on, the agent writes files directly into the repository and
  each reply lists the changed files plus a "How to test" section. The code is reviewed in
  the diff view and in git instead of in chat.
- **Problem found:** none so far. The trade-off is that the full code no longer appears in
  the conversation, so the conversation alone is not a full record. Git history covers that.
- **Change made and why:** replaces the rule "give complete files" from v1 of the spec.
  Reason: a 30-file reply cannot be read or reviewed, and the files are the real artefact.

### [Gameplay] Survivors-style controls: auto-fire instead of mouse aiming — 2026-11-18 — Esteban
- **Goal:** change the control scheme before milestone 2 builds enemies on top of it.
- **Tool/model:** Claude Code, Claude Opus 5.5.
- **Prompt (exact):** "before going to milestone 2 some things: I want autoshoot, not clicking
  with a scope, only wasd for movement and then use the mouse when the ability pool pops up,
  like a roguelike. Lets go with milestone 2"
- **Result:** the weapon now fires by itself at the nearest enemy that is within range *and*
  in line of sight (the agent added line of sight on its own so you don't waste shots into
  rocks). The mouse is kept free for the level-up cards. The agent kept Space as the dodge
  roll and said so explicitly, because the enemies it was about to build (tiki bullet rings,
  Crab King) are designed around dodging. Recorded in `design/game-brief.md`, section 4.
  Milestone 2 was built on top ([changelog](changelog.md)).
- **Problem found:** the prompt was ambiguous about the roll ("only wasd for movement").
  The agent picked an interpretation and flagged it for confirmation instead of guessing
  silently. Still open: does the team want the roll?
- **Change made and why:** v1 of the spec said "WASD to move, mouse to aim, left click to shoot"
  (Enter the Gungeon style). The only reason given in the prompt is "like a roguelike".
- **Correction (2026-11-25):** the first version of this entry, written by the AI, gave a reason
  the author never stated (that hand-aiming "made the player stand still") and said the change
  followed playing milestone 1. Both were invented and have been removed. See the limitations below.

### [Gameplay] Level-up cards: ask for a recap, then approve — 2026-11-25 — Esteban
- **Goal:** build milestone 3, after checking what it contains.
- **Tool/model:** Claude Code, Claude Opus 5.5.
- **Prompt 1 (exact):** "so, lets go with the phase 3, but before it, could you remember me what is abot?"
- **Result 1:** a summary of milestone 3, the 8 abilities from the spec, what is left out (bad perks,
  milestone 6), and three questions: keep the Space roll (the fire-trail card needs it)? can cards
  stack (the spec does not say)? correct the docs at the same time?
- **Prompt 2 (exact):** "go", which the reply had defined as: keep the roll, stack the cards, fix the docs.
- **Result 2:** milestone 3 ([changelog](changelog.md)). This also settles the open question about the
  roll from the previous entry.
- **Problem found:** all the new tests passed on their first run, which says little about the tests.
- **Change made and why:** the AI then broke the code on purpose in 14 ways. The tests caught 13; the
  other one changes nothing today (only one ability affects the fire rate). One test was also found
  to check a copy of the config instead of the real one, and was fixed.

### [Balance] Shorter and harder after playing — 2026-11-25 — Esteban
- **Goal:** make the match shorter and more difficult before the art pass.
- **Tool/model:** Claude Code, Claude Opus 5.5.
- **Prompt (exact):** "before going to milestone 4, i would improve the game by reducing the timer from
  ten to five because is too long, and also making it harder, because there are too few creatures and
  is very easy"
- **Result:** instead of guessing numbers, the AI wrote a throwaway bot that plays whole matches without
  graphics, confirmed the complaint (1.7 enemies on screen in round 1, no damage taken), and compared
  six settings. It chose the middle one ([changelog](changelog.md)).
- **Problem found:** the prompt names the problem but not a target ("harder" than what?). Halving the
  timer alone would have left round 1 as empty as before (1.8 enemies on screen).
- **Change made and why:** spawn rate and enemy mix changed along with the timer. Two stronger settings
  were rejected because no bot got past round 3. Whether this is the right difficulty for a person
  still has to be played.

### [Balance] A bit softer: round 4 was a wall — 2026-11-25 — Esteban
- **Goal:** keep the new difficulty but make the match passable.
- **Tool/model:** Claude Code, Claude Opus 5.5.
- **Prompt (exact, in Spanish):** "un poco mas chill, no mucho pero que sea pasable, porque ahora la fase
  4 no he sido capaz" (a bit more chill, not much but passable, because I was not able to pass phase 4).
  "Phase 4" was read as round 4 of the match.
- **Result:** the AI compared 9 softer settings with the bot and chose one that softens the climb
  between rounds ([changelog](changelog.md)).
- **Problem found:** the first idea, only spawning fewer enemies, did not help the bots: fewer enemies
  also means less XP and fewer cards. With 20 matches per setting the results were also too noisy.
- **Change made and why:** spawn growth, enemy health growth and enemy mix were softened together, and
  the final comparison used 40 matches per setting. One more starting heart was tested and left out,
  because it went further than "a bit".

### [Balance] A little bit less in round 5 — 2026-11-25 — Esteban
- **Goal:** fine-tune the late rounds.
- **Tool/model:** Claude Code, Claude Opus 5.5.
- **Prompts (exact):** "damelo en la ronda 5 para probar" (give it to me at round 5 to try), then
  "a little bit less".
- **Result:** the AI opened round 5 with 15 cards, then compared five small changes on that same setup
  and on full matches, and applied one ([changelog](changelog.md)).
- **Problem found:** "a little bit less" does not say less of what. It was read as less difficulty in
  the late rounds, and the reply said so.
- **Change made and why:** only the growth per round was lowered, so the early rounds, which the author
  had found too empty at first, stay as they are.

### [Gameplay] Final boss duel after the timer — 2026-11-25 — Esteban
- **Goal:** give the solo match an ending.
- **Tool/model:** Claude Code, Claude Opus 5.5.
- **Prompt (exact):** "when surviving the 5 minutes, make a 1v1 against the final boss, not at the same
  time when the timer is out"
- **Result:** a duel phase, a new boss and a victory screen ([changelog](changelog.md)).
- **Problem found:** tests passed, but a bot fighting the boss showed it was stuck behind rocks for about
  11 of every 35 seconds: it was too big for the paths enemies follow.
- **Change made and why:** bosses may now cross rocks and water. That would have made a boss standing on a
  rock impossible to hit, because rocks stop shots, so bosses crush rocks. The time spent stuck fell to
  0.1 to 0.3 s. The author played it and answered "ok perfect push it". Open question for milestone 8: how this duel fits with the final PvP of the original spec.

### [Multiplayer] A prompt only for the online mode — 2026-11-25 — alvarofeher
- **Goal:** build a working online mode (milestone 5), nothing else.
- **Tool/model:** Claude Code (VS Code extension), Claude Opus 5.5. The model wrote this prompt
  after reading the code base.
- **Prompt:** [`prompts/online-prompt-v1.md`](../prompts/online-prompt-v1.md). Techniques: role,
  context taken from the real code (file names, sim API, transport interface), explicit
  in-scope and out-of-scope lists, numbered constraints, step-by-step plan with a stop for
  approval, a self-review checklist that requires evidence, and a one-row example
  (few-shot) of the schema table we expect.
- **Result:** pending; this prompt has not been run yet.
- **Problem found (with the previous version):** section 7 of `game-prompt-v1.md` mixed the
  online mode with perks, the Gulag, bots and the final PvP, and it said nothing about the
  card pause: `world.paused` stops the whole world, so in a shared room one player's card
  choice would freeze everyone.
- **Change made and why:** this prompt covers only online play, names the card-pause trap, and
  forbids copying the simulation to the server. Its checklist also asks the agent to report
  any unchecked item as unchecked, because earlier the AI documented things it had not
  verified (see "Model limitations" below).

### [Multiplayer] v2: own islands, shared clock, curses and a final fight — 2026-11-25 — alvarofeher
- **Goal:** online play in which every player survives their own rounds, all on one clock, can
  send curses to the others when leveling up, and ends in a fight between the survivors.
- **Tool/model:** Claude Code (VS Code extension), Claude Opus 5.5.
- **Prompt (exact request to the model):** "make it so many players play their own rounds but
  start at the same time and end up fighting each other. players can choose debuffs when
  leveling up". Result: [`prompts/online-prompt-v2.md`](../prompts/online-prompt-v2.md).
- **Result:** pending; this prompt has not been run yet.
- **Problem found (with v1):** v1 only gave co-op in one shared arena. It ruled out the final
  PvP, and players could not hurt each other anyway, because player bullets only hit enemies.
- **Change made and why:** one world per player on the server with a match clock shared by the
  room. Curses are offered as one of the 3 level-up cards and need a target. When the clock ends,
  the survivors move into one PvP arena where player bullets hit players. Because the clock is
  shared, a card choice can no longer pause a player's world, so online play uses a card timeout
  instead. Online, the PvP replaces the final boss duel; solo keeps the boss. This answers the
  open question in the previous entries. Bots were added so one person can test a full match,
  and step 1 now asks the model to point out anything in the prompt it thinks is a bad idea.

### [Multiplayer] v2 run: plan (step 1) and server (step 2) — 2026-11-25 — alvarofeher
- **Goal:** run [`online-prompt-v2.md`](../prompts/online-prompt-v2.md) step by step.
- **Tool/model:** Claude Code (VS Code extension), Claude Opus 5.5.
- **Prompt:** the v2 prompt as written. After the plan, the author replied "go".
- **Result, step 1 (plan, no code):** the model read the code first and proposed keeping all match rules
  in a plain-JS `match.js`, with a thin Colyseus room around it, so every rule can be tested without a
  network. It also pushed back on parts of the prompt, as the prompt asked:
  - 5 of the 6 curses: the seagull needs a new entity, AI, art and sync, about as much work as the others together.
  - PvP would last about 3 s with 3 hearts and auto-aim, so it proposed a PvP health knob.
  - Random-walking bots die early, so the last-alive rule ends a bot match before the PvP; it proposed `?botsTough`.
  - The fog curse is drawn by the client, so a modified client could remove it.
  - It flagged its own knowledge of Colyseus 0.18 as a risk.
- **Result, step 2:** the server room, the shared clock, the card timeout, last-alive and bots, with 45 new
  tests; see the [changelog](changelog.md#2026-11-25--online-server-own-arenas-on-one-shared-clock-plus-test-bots--alvarofeher--commit-pending).
  The model installed the `colyseus` meta-package, saw it pulls in auth, monitoring and Redis, and replaced
  it with the three packages the server strictly needs, as the prompt's dependency rule asked.
- **Problem found:** see the three new items in "Model limitations" below (outdated API knowledge, a
  test that passed for the wrong reason, and a blocked destructive command). Also, the benchmark
  first reported 0 ms with 0 enemies: its warm-up ran past the end of the match. The model fixed the
  script instead of reporting the number.
- **Change made and why:** none to the prompt yet. Steps 3 to 7 follow.

### [Multiplayer] v2 run: step 3 (browser client) — 2026-11-25 — alvarofeher
- **Goal:** step 3 of [`online-prompt-v2.md`](../prompts/online-prompt-v2.md): `ColyseusTransport`,
  interpolation, lobby and room codes; two tabs each play their own island.
- **Tool/model:** Claude Code (VS Code extension), Claude Opus 5.5.
- **Prompt:** the author replied "go" to the step 2 report.
- **Result:** see the [changelog](changelog.md#2026-11-25--play-online-in-the-browser-menu-lobby-room-codes-own-island-each--alvarofeher--commit-pending).
  The model checked its work by driving two headless Chrome tabs from a throwaway script: create, join with
  the code, start, compare both islands, pick a card, play to the end. It also looked at the screenshots.
- **Problem found:** all three bugs of this step were found in the browser, after the unit and server tests
  had passed:
  - **The timers disagreed.** Found by looking at the screenshots: only the host's URL had `?fast`.
  - **Players were disconnected after the match.** Both players were dropped about 3 s after the winner
    was shown. See "Model limitations" below.
  - **Cards stayed over the end screen.** A dead player's last snapshot still held an open card choice.
  - The model also wrote an invented game title ("CASTAWAYS") and tagline into the menu, then replaced
    them with the page title and a plain description, because the title has not been chosen.
- **Change made and why:** none to the prompt. The run itself is the lesson: a passing test suite missed
  three visible bugs, which supports the prompt's demand for screenshots and "not checked" honesty.

### [Multiplayer] Play across the internet with a Cloudflare tunnel — 2026-11-25 — alvarofeher
- **Goal:** let people on different computers and different networks join the same room.
- **Tool/model:** Claude Code (VS Code extension), Claude Opus 5.5.
- **Prompt:** three short conversational prompts, each narrowing the goal:
  1. "for the online feature should it run on cloudflare tunnels?" (asks for an opinion, no code)
  2. "i want to do whatever allows me to play with different people with different computers"
  3. "wait, and to make it reachable across the internet? not within the same wifi"
- **Result:** for prompt 1 the model read the client and server code before answering. It found
  that the client built `wss://<host>:2567`, which a tunnel cannot serve because a tunnel only
  answers on port 443, and that Vite 6 blocks unknown hosts. It recommended one tunnel, with Vite
  forwarding `/colyseus` to the game server. After prompt 2 it built that and added `npm run online`.
  It tested it by joining a room with two clients through the public `trycloudflare.com` URL.
  See the [changelog](changelog.md).
- **Problem found:** the first real test through the tunnel returned **403**. An older Vite server
  from an earlier session was still listening on `[::1]:5173`, and `localhost` resolved to it. The
  model found this with `lsof` instead of guessing. It pointed the tunnel at `127.0.0.1` and turned
  on `strictPort`.
- **Change made and why:** prompt 3 came in while the model was already building and testing. No
  change was needed, because a Cloudflare tunnel is already reachable from any network. The lesson
  is that prompt 2 described the outcome ("different people, different computers") rather than a
  technology, which left the model free to choose. Prompt 3 checked that the choice met the real
  need: a different network, not only a different Wi-Fi.

### [Art] Milestone 4, first attempt (stopped) — 2026-11-25 — Esteban
- **Goal:** the island art pass of the original spec.
- **Tool/model:** Claude Code, Claude Opus 5.5, all art drawn in code.
- **Prompt (exact):** "ok perfect push it and we can continue with phase 4", then, while the AI was
  working: "stop, ill have a propper prompt with the art section and then ill pass it to you".
- **Result:** a new island layout, a painted ground (rendered to an image, never seen in the game), and
  untested code for props, lighting and particles. Set aside in a local git stash, not in the repository.
- **Problem found:** the go-ahead gave no art direction beyond the spec, so the AI chose the style itself.
- **Change made and why:** stopped by the author, who will write a dedicated art prompt.

### [Gameplay] Salesman, money, hearts, menu and music — 2026-11-25 — Esteban
- **Goal:** something to do between fights, a reason to collect drops, and a proper start to the game.
- **Tool/model:** Claude Code, Claude Opus 5.5. Music: Suno and Google generative AI (see
  `assets/audio/README.md`).
- **Prompt (exact, with three songs attached):** "add a character that is a salesman and he can inform of
  the status of the other players. mark it in the map somehow  you must interact with him with E to also
  buy only one random buff roll. Add the posibility of enemies droping money randomly to trade later. Make
  it balanced. Also that they can drop randomly hearts with a "low" rate. Add also a menu to start the run
  with settings and things like that. Ill give to you the music of each phase."
- **Result:** all of it ([changelog](changelog.md)).
- **Problem found:** two ambiguities. "Only one random buff roll" was read as one per round, and the songs
  were assigned to phases by their titles, since the AI cannot listen to them. "Make it balanced" had no
  number: the AI's first guess for the drop rates nearly quintupled the bots' wins.
- **Change made and why:** each effect was measured separately (hearts alone, shop alone), which showed
  that hearts made the game easier far more than the shop, and the rates were set from that.
- **Follow-up prompt (exact, in Spanish):** "hay 3 musicas diferentes, una para menú, pausa y salesman
  (island pixel waves), para el juego normal (under the canopy), y por ultimo para el boss (claws of the
  mangrove)" (there are 3 songs: one for menu, pause and salesman, one for the normal game, one for the
  boss). The AI's guess from the titles was wrong for rounds 1-2, pause and salesman, and was replaced.

### [Art] Graphics upgrade, M0 — 2026-11-25 — Esteban
- **Goal:** apply the dedicated graphics prompt, one milestone at a time.
- **Tool/model:** Claude Code, Claude Opus 5.5. The prompt itself was written with another AI session; its three
  log entries are in `improved_graphics/prompt-log-entries.md` and still need the name of their author.
- **Prompt (exact, with `improved_graphics.zip`):** "subelo a github and then graphics, make sure to use the
  prompt in  GRAPHICS_UPGRADE_PROMPT.md", and later "completa el m0 y para ahi, continuare mañana" (finish M0
  and stop there, I will continue tomorrow).
- **Result:** M0 done ([changelog](changelog.md)).
- **Problem found:** the AI had run ahead and drafted M1 to M3 before showing M0.
- **Change made and why:** the draft was set aside in a git stash, unverified, and the project left at M0.

### [Art] Graphics upgrade, M1 to M4 — 2026-11-25 — Esteban
- **Goal:** the rest of the graphics prompt.
- **Tool/model:** Claude Code, Claude Opus 5.5.
- **Prompt (exact):** "continue now till the end of mx", read as "through the last milestone".
- **Result:** 15 upgrades ported from the reference code ([changelog](changelog.md)).
- **Problem found:** the reference was made for an older version. The bigger boss could not be hit at its edge,
  the victory screen hid the death sequence, the wreck stood on the salesman, bullets hid behind palm leaves,
  and the first captures were not repeatable: the game ran before the harness started, and tweens read the
  real clock.
- **Change made and why:** each was fixed while porting, and the new collision, art and flags got tests. Shipping
  working reference code with target images made the result match far better than the earlier free attempt.

### [Gameplay] Phase 1: timed status effects and buff pickups — 2026-11-25 — Team
- **Goal:** prioritize a brainstormed list of ~22 buffs, debuffs, and map/combat ideas against the current Milestone 3 architecture, then plan and implement Phase 1 (timed status-effect framework, attacker source tracking, and buff pickup loop).
- **Tool/model:** Antigravity IDE (Gemini 4 Hydrogen for prioritization/planning, Gemini 4 Neon for execution).
- **Prompt (summary, multi-turn):**
  1. Supplied the brainstorm list of buffs, debuffs, and map ideas and asked for complexity/feasibility ordering given multiplayer is not yet built.
  2. Refined constraints: build the timed buff/debuff system now, keep multiplayer-dependent and auto-aim-conflicting ideas for later, target ~12 total buffs and debuffs, and outline "next plans".
  3. Invoked `/plan phase 1` and approved the resulting implementation plan (`implementation_plan.md`).
- **Result:** implemented the pure-JS `EFFECT_TYPES` registry, `effects.js` lifecycle system (`applyEffect`, `updateEffects`, `clearEffects`), `damagePlayer` `source` tracking + `onPlayerDamaged`/`onEnemyDamaged` hooks, `pickups.js` spawning/collection with `doubleXp` as the first buff, client pickup/HUD views, `?pickup` dev option, and unit tests (`effects.test.js`, `pickups.test.js`, `damage.test.js`, `art.test.js`).
- **Problem found:** during verification, `damage.test.js` initially asserted `attackerId: null` for a player-killed coconut explosion, whereas `coconut.js` forwards `killerId` (`'p1'`) to `queueExplosion()` so chain-reaction kills credit the player.
- **Change made and why:** updated the test expectation to match existing explosion credit propagation (`attackerId: 'p1'`) without changing coconut behavior.

### [Gameplay] Phase 2+3: timed buffs, shield/bomb cards, and volcano hazards — 2026-11-25 — Team
- **Goal:** implement the 5 remaining solo timed pickup buffs, 2 defensive/artillery card abilities (`orbitShield`, `bombCannon`), and the dynamic volcano eruption hazard system, keeping simulation strictly decoupled from Phaser rendering so parallel teammate work on graphics, audio, and multiplayer remains unblocked.
- **Tool/model:** Antigravity IDE (Gemini 4 Hydrogen for `/grill-me` alignment & `/plan`, Gemini 4 Flash for `/swarm` subagent fanout).
- **Prompt (summary, multi-stage):**
  1. **Interactive Alignment (`/grill-me`):** Clarified mechanics and constraints through structured questions:
     - Buff behaviors: `totalShield` makes player invulnerable; `multiDirFire` shoots in 4 cardinal directions; `lifesteal` heals 1 HP every 8 enemy hits or kills up to 3 heals; `thorns` reflects damage back to attackers (capped at 20 against bosses); `homing` steers bullets toward nearest enemy.
     - New card abilities: `orbitShield` spawns orbiting shells that absorb enemy bullets (and reflect them at level 3+); `bombCannon` periodically lobs explosive shells over obstacles toward nearest enemy.
     - Hazards: Volcano periodic eruptions drop fiery warning rings and falling rocks across walkable island sand that damage players and enemies.
     - Integration safety: zero changes to `tiles.js`, `beach.js`, `tileArt.js`, or `MapView.js` to avoid conflicts with ongoing graphics/tileset overhaul.
  2. **Architectural Plan (`/plan`):** Formulated two-stage execution architecture with strict boundaries: Stage 1 isolated feature authoring (`effects-author`, `abilities-author`, `hazards-author`, `art-author`), Stage 2 integration & validation (`sim-integrator`, `client-integrator`, `verifier`, `docs-author`).
  3. **Swarm Execution (`/swarm`):** Orchestrated 8 specialized subagents working on non-overlapping file sets with strict coordination through typed `SimEvent` queues (`totalShieldBlocked`, `shieldBlocked`, `shieldReflected`, `thornsHit`, `lifestealHeal`, `bombLaunched`, `volcanoStarted`, `volcanoRockImpact`) and plain serializable JSON state (`world.bombs`, `world.hazards`, `player.effects`).
- **Result:**
  - `effects-author` created `totalShield.js`, `multiDirFire.js`, `lifesteal.js`, `thorns.js`, `homing.js`.
  - `abilities-author` implemented `bomb.js` entity, `orbitShield.js` (with bullet blocking and L3+ reflection), and `bombCannon.js` (ballistic arc over rocks).
  - `hazards-author` implemented `src/shared/sim/systems/hazards.js` with `spawnVolcanoRock`, `triggerVolcanoEruption`, and `updateHazards`.
  - `art-author` added 11x11 icons in `effectArt.js` & `cardArt.js` plus 8x8 `orbitShield`, 7x7 `bomb`, and `shieldAura` ring sprites in `sprites.js`.
  - `sim-integrator` hooked all entities, effects, abilities, weapons, combat steering, hazard updates, and damage checks into simulation loop.
  - `client-integrator` implemented pooled `AbilityViews.js` (orbiting shells, ballistic bombs, hazard warning rings & rocks), player invulnerability pulse in `PlayerView.js`, and particle/sound event hooks in `EffectsSystem.js`.
  - `verifier` authored 14 comprehensive unit tests in `effects.test.js`, `abilities.test.js`, and `hazards.test.js`, bringing coverage to 160 passing unit tests with 0 failures, and verified clean Vite bundle build.
  - `docs-author` updated `changelog.md` and `prompt-log.md`.
- **Problem found:** when multiple agents modify a shared codebase in parallel, simultaneous edits to central orchestrator files like `world.js`, `combat.js`, or `config.js` cause merge collisions and race conditions. Furthermore, client visual systems risk tightly coupling Phaser sprites with game state.
- **Change made and why:** enforced a staged pipeline where authors wrote self-contained modules first, followed by single dedicated integrators (`sim-integrator`, `client-integrator`) who wired them into core loops. Used decoupled typed SimEvents and plain JSON data in `world` state, ensuring sim remains 100% pure JS and headless testable while completely isolating map/tileset files for the graphics team.

### [Deployment] Set up GitHub Pages from the plan — 2026-11-25 — brandocorti, oscarcuevasm
- **Goal:** put the game online, following `docs/deployment-plan.md` (written by oscarcuevasm, commit
  `f444cd4`), working on the `deployment` branch he created and merging into `main` only at the end.
- **Tool/model:** Claude Code (Sonnet 5.5) in VS Code.
- **Prompt** (originally in Italian, translated): "Look at deployment-plan.md and tell me what there is to
  do", then "On this branch we will do the whole deployment spec, so first we push to deployment and
  merge later. Organise the code, get started, and tell me what I can do myself."
- **Result:** the agent first only read the plan and compared it with the repo (no `base`, no workflow, no
  README link). After the second prompt it added `base: './'`, created `.github/workflows/deploy.yml` and
  ran `npm run smoke` (134 tests, build OK).
- **Problem found:** the plan says to push to `main`, but the team wants to work on `deployment` first. The
  workflow only triggers on `main`, so a push to `deployment` publishes nothing (this is intended). Also
  the Pages setting can only be changed by the repo owner, so the agent cannot finish this alone.
- **Change made and why:** kept the workflow trigger as in the plan instead of adding `deployment`, so a
  half-finished branch can never overwrite the public site. The agent did not commit or push; that stays a
  human step.

### [Naming] Rename the game and the repo to Claw Survival — 2026-11-27 — brandocorti
- **Goal:** replace the placeholder title `[GAME TITLE]` and the repository name `GEN_AI` with the final name,
  everywhere.
- **Tool/model:** Claude Code (Sonnet 5.5) in VS Code.
- **Prompt** (originally in Italian, translated): "Can we change the name of the repo and the name of the game
  everywhere to Claw Survival?"
- **Result:** the agent searched the repo first, then asked two questions: which repo slug (answer:
  `Claw-Survival`) and whether to touch the original prompt file (answer: leave it as it is). It then replaced the
  names in the docs, `package.json`, the page title and the menu title.
- **Problem found:** a blind find-and-replace would have rewritten history: the original prompt
  (`prompts/game-prompt-v1.md`) and older changelog entries must keep the names they had at the time. The rename
  was first done on the `deployment` branch; `main` had moved on and had two more places with the old name (the
  menu title in `MenuScene.js` and the local-storage settings key), which a copy of the first change would have missed.
- **Change made and why:** the agent searched `main` again instead of copying the diff, and applied the rename
  there separately. It renamed the settings key too, for consistency, which resets saved settings once.

### [Merge] Merge main into the online branch: one clock per island — 2026-11-27 — alvarofeher
- **Goal:** bring `main`'s gameplay (salesman, money, hearts, menu, music, graphics) into the online
  branch without changing it, and add online play on top.
- **Tool/model:** Claude Code (Claude Opus 5.5) in VS Code.
- **Prompt (a conversation, in order):**
  1. "how hard would it be to merge the online branch with the main branch?" then "dont do anything
     yet, just evaluate". The model dry-ran the merge (`git merge-tree`, nothing touched): 7 files in
     conflict, and a bigger problem than the conflicts. `main`'s salesman pauses the game, but the
     online branch shares one clock between all islands and therefore never pauses.
  2. "should i first merge main into tryinOnline branch? and then you fix whatever but just keping the
     online side from my branch and leave main as it is gameplay wise, just adding online feature".
     The model agreed and proposed: main wins on gameplay, the online branch wins on networking.
     It suggested that online the shop could not pause and should time out like the cards.
  3. **The correction:** "why cant it be frozen online if players dont play in the same island? each
     player plays its own solo run until they reach the final. if any debuff is sent just make it show
     when the player closes the salesman of finishes choosing an ability".
  4. "each island uses its own clock, each player will do different amount of rounds depending on its
     skill, its part of the game". The model pointed out that on `main` rounds are fixed by time (5 x 60 s),
     so skill would not change the number of rounds, and offered three rule sets (A: clear a wave to
     advance, B: fixed time with endless rounds, C: keep main's timed rounds).
  5. "with C can we make the choosing of cards and salesman stop the game while that player chooses and
     not affect others?" then "then lets do it this way i just merged main into tryingOnline."
- **Result:** the merge was resolved with one clock per island (see the [changelog](changelog.md)).
  Cards and the salesman freeze only the player's own island, the auto-pick is gone, and the salesman,
  coins and hearts work online. The model also added an end-to-end server test (E at the salesman over
  real WebSockets) and played a two-player match in two headless Chrome tabs. Screenshots are in
  `production/qa/evidence/`.
- **Problem found:**
  - The model's first plan treated the shared clock as a constraint of online play. It was only a design
    choice of the earlier online prompt ([v2: own islands, shared clock](#multiplayer-v2-own-islands-shared-clock-curses-and-a-final-fight--2026-11-25--alvarofeher)).
    The person, who knows the game design, saw that separate islands do not need a shared clock.
  - Prompt 4 mixed two ideas: per-island clocks, and "different amount of rounds depending on skill".
    The second does not follow from the first under `main`'s rules. The model checked the round rules in
    the code instead of assuming, and asked before changing gameplay.
  - The model's first headless test showed the shop "open" while the island's clock still moved. The game
    was right; the test script was wrong: it kept pressing E until the client saw the shop, and on the
    server a second E closes the shop. The script was changed to press once.
- **Change made and why:** prompt 3 changed the design (the shop timeout was replaced by per-island
  freezing), and prompt 5 fixed the round rules (C: timed rounds, as on `main`). Asking "evaluate first"
  (prompt 1) gave a cost estimate and exposed the design clash before any file was touched.
- **Open:** an optional cap on total pause time per player, so nobody can keep the others waiting forever;
  debuffs that wait until the player closes the shop or picks a card (prompt 3) are not built yet.

### [Bug] "It gets frozen" — 2026-11-27 — alvarofeher
- **Goal:** fix a freeze seen when testing the merged online mode by hand.
- **Tool/model:** Claude Code (Claude Opus 5.5) in VS Code.
- **Prompt:** "how can i test the online", then, after trying it: "it gets frozen".
- **Result:** the model did not ask for more detail first. It reasoned about what the merge had
  changed: frozen islands keep the same world time, and the client's snapshot buffer drops any snapshot
  that is not newer (`SnapshotBuffer.push`). It wrote a test that sends a frozen island through the real
  encode, wire, decode and buffer path. The test failed: the shop never even showed as open, and a
  purchase or the second card choice never arrived. It then fixed the snapshot to carry the server's
  clock (always moving) next to the island's own time, and the test passed.
- **Problem found:** the model's own headless check of the merge had passed, because it bought nothing
  and never had two level-ups at once. A two-word bug report from a person playing found what the
  automated play-through missed.
- **Change made and why:** a regression test (`tests/unit/net/frozenIsland.test.js`) now covers
  buying and a double level-up on a frozen island. It was watched failing before the fix.

### [Bug] "It finishes after one round" — 2026-11-27 — alvarofeher
- **Goal:** online runs should last up to the final boss, and solo should still work after an online match.
- **Tool/model:** Claude Code (Claude Opus 5.5) in VS Code.
- **Prompt:** "it finishes after one round why? it should get till the boss. also if i finish the online
  game and want to play solo I cant"
- **Result:** the model traced both bugs to their causes before changing code:
  1. The match still used the first online design's rule "with 2+ players, end as soon as at most one
     is alive", and online islands were built without the final boss. With an idle second window, the
     other player died in round 1 and the match ended for both.
  2. Phaser's `Systems.start` only replaces a scene's data when new data is given (checked in
     `node_modules/phaser/src/scene/Systems.js`), so the menu's `scene.start('Game')` reused
     `{ mode: 'online', transport }` from the finished match.
  It wrote the new rule tests first (7 failed on the old code), then changed `match.js`: every island
  gets its final boss, deaths only take that player out, and the match ends when every run is over.
  The winner rule was the model's own proposal and is a placeholder until the PvP final exists.
  A two-browser run confirmed: the guest leaves and the host plays on; then the host goes back to the
  menu and a solo run starts.
- **Problem found:** the rule was written for a different game design (a shared PvP match) and survived
  the merge because no test described the new design. One of the model's new tests also hung: it waited
  for an island that was frozen on purpose by an unpicked card.
- **Change made and why:** tests now state the per-island rules ("when a player dies the others play
  on", "each island gets its own final boss"). Every scene start passes its data explicitly.

### [Online] Spectating for players who are out — 2026-11-27 — alvarofeher
- **Goal:** let players who died online watch the players still playing, and switch between them.
- **Tool/model:** Claude Code, Claude Opus 5.5.
- **Prompts (exact), in order:**
  1. "how hard would it be to make the other online players who died be able to watch the remaining players
     gameplay. if there are many give them an option to swap views" (asked for an estimate first, not code)
  2. "right now im in the online gameplay branch. i dont want to merge the animation yet"
  3. "go ahead" (after the AI proposed the behaviour, defaults and file list)
- **Result:** the estimate (about a day, mostly client work) came first, then a plan with defaults (2 s delay,
  Q / E, auto-switch) that was approved before any code. The server stays authoritative: the client only asks for
  the next or previous player. Unit tests, a real-server test, and a browser run against 3 bots.
- **Problem found:** (1) Switching islands would have made every sprite slide from one island to the other, because
  the client smooths movement between the last two snapshots; the buffer now starts over when the island changes.
  (2) Many places assumed your own player is on the island being drawn (camera, HUD, cards, shop, shake), which
  would have stopped drawing while watching; they now follow the player on screen. (3) One of the AI's own tests
  was wrong (it expected the match clock to keep running after everyone was out), and its first browser check
  read the result too early; both were corrected, not the code.
- **Change made and why:** asking for an estimate before code, then approving a plan, kept the change to the files
  listed up front; the AI also noticed that the boss intro animation (on another branch) would not freeze an
  online game, which is noted for when the branches are merged.

### [Juice] Comic "HIT!" pop-up when the hero is hit — 2026-11-27 — alvarofeher
- **Goal:** clearer feedback when the player takes damage.
- **Tool/model:** Claude Code, Claude Opus 5.5.
- **Prompt (exact):** "put some feedback for the hits the character receives. make a HIT text appear in bold
  thick white letters for a short time in a comic style next to the character."
- **Result:** a "HIT!" sprite generated in code (chunky 2-px letters, thick dark outline, drop shadow, slanted)
  that pops in with a random tilt next to the hero, holds, then floats up and fades (about 0.5 s).
  [Changelog](changelog.md).
- **Problem found:** in the first in-game capture (`production/qa/evidence/2026-11-27-14-52-59_hit-text-hold.png`)
  the slant moved whole letter blocks, so the edges were jagged and the "H" looked like an "N". The game's
  3x5 pixel font was too small to look "bold and thick", so the AI drew new glyphs instead of reusing it.
- **Change made and why:** the slant now shifts one texture pixel every 3 rows, the letters are 7 rows tall and
  the H has a wider gap. The second capture (`2026-11-27-14-53-35_hit-text-hold.png`) reads clearly.

### [Art] Generated entrance animation for the Crab Emperor — 2026-11-27 — alvarofeher
- **Goal:** replace the code-drawn boss name card with a generated entrance animation that pauses the game.
- **Tool/model:** animation: TODO (tool and prompt used to generate `assets/animations/crab_intro_animation/`).
  Integration: Claude Code, Claude Opus 5.5.
- **Prompt (exact, integration):** "i added in assets a folder for the crab intro animation. it is a generated
  animation that must replace the current intro for the final boss. i want the animation to appear and stop the
  game while it plays. keep the music running while it plays and let the game continue after it"
- **Result:** the 90 transparent overlay frames play at 30 fps over the frozen game; the music is untouched; a 0.3 s
  fade-out at the end, then play resumes ([changelog](changelog.md)).
- **Problem found:** the animation has no outro (it ends on a held pose), so cutting straight back to the game was
  abrupt; a short fade was added. The production build inlines the smallest frames as `data:` URLs, so ordering
  frames by URL would have scrambled them; they are ordered by file name instead.
- **Change made and why:** the animation pauses together with the pause menu, so opening the menu during it does
  not skip it.

### [Art] Boss entrance animation, second version — 2026-11-27 — alvarofeher
- **Goal:** a stronger Crab Emperor portrait in the entrance animation.
- **Tool/model:** animation: TODO (tool, and the prompt changes from the first version). Integration: Claude Code,
  Claude Opus 5.5.
- **Prompt (exact, integration):** "make it with the new crab intro animation. remove the old one if needed"
- **Result:** a new 90-frame set with a muscular, open-jawed crab replacing the round one; same layout and timing,
  so only the folder the game reads changed.
- **Problem found:** TODO (what was wrong with the first portrait).
- **Change made and why:** TODO (what changed in the generation prompt and why).

### [Merge] Boss entrance into the online branch: freeze on the server — 2026-11-30 — alvarofeher
- **Goal:** bring the boss entrance animation and the "HIT!" pop-up into `tryingOnline`, with the game frozen
  (or at least harmless) for the player while the entrance plays, online too.
- **Tool/model:** Claude Code (Claude Opus 5.5) in VS Code.
- **Prompts (exact), in order:**
  1. "can i merge this into the tryinhOnlineTest?"
  2. "yes do the merge but i want the game to freeze or not affect the player during the boss cutscene"
- **Result:** the model dry-ran the merge first (`git merge-tree`, nothing touched): 4 files in conflict, and one
  that needed a design decision. The cutscene froze the game on the client, which the online server ignores.
  After prompt 2 it moved the freeze into the shared simulation (`world.cutsceneLeft`, checked first in
  `stepWorld`), so the server holds that island exactly like it does for the shop. See the [changelog](changelog.md).
- **Problem found:** the model's first answer was wrong on one point. It searched for `finale: 'external'` and
  concluded the Crab Emperor never appears online, so the freeze question would not matter there. The online
  branch's own changelog, read while resolving the doc conflicts, showed that every online island now ends with
  its own Emperor; `finale: 'external'` is dead code left in the spawner. The model corrected itself before writing code.
  It had also proposed sending "stand still" input while the cutscene plays, which would still have let the boss and
  bullets hurt the player; the user's prompt asked for no effect on the player, which only a server-side freeze gives.
- **Change made and why:** the hold is computed from the animation (`frames / fps + fadeOutSeconds`) so the
  simulation and the overlay end together. A regression test was watched failing with the hold disabled.
- **Follow-up prompt:** "make sure the game does not break". The model drove the real game in headless Chrome
  (solo, `?classic`, pause during the entrance, and an online match against a bot on a real server with a
  shortened match) and checked the frozen clock and position from the game state, not only from screenshots.
  Everything passed; the only console error was a missing favicon, which it traced before dismissing.

### [Merge] Online play lands on main — 2026-11-30 — alvarofeher
- **Goal:** move the finished online branch into `main`.
- **Tool/model:** Claude Code (Claude Opus 5.5) in VS Code.
- **Prompt (exact):** "merge tryingOnline into main"
- **Result:** a dry run first showed that `main` had moved on (the rename to Claw Survival by a teammate) and that only
  the two docs files conflicted. Both sides' entries were kept.
- **Problem found:** a clean code merge does not prove the rename reached files that exist only on the online
  branch (lobby, server, tools). The model searched the merged tree for the old names (`[GAME TITLE]`,
  `island-roguelike`, `GEN_AI`) and found none, then reran the tests and the browser checks on the merged result.
- **Change made and why:** none needed in the code; the check is recorded because the rename prompt above hit the
  same risk on another branch.

### [Art] Bigger, spinning heart pickups — 2026-12-02 — alvarofeher
- **Goal:** make the hearts lying on the ground bigger, more visible and more attractive, in the game's pixel-art style.
- **Tool/model:** Claude Code (Claude Opus 5.5) in VS Code.
- **Prompt (exact):** "make the hearts that are given bigger and more visible. make them spin horizontally and be
  visible and attractive following the aesthetic of the game"
- **Result:** the model read the existing art first (the coin's 4 hand-drawn spin frames, the 1-px dark outline,
  the palette) and drew one new 13 x 11 heart with highlight, shine and shade. Instead of drawing every spin frame by
  hand, it generates 8 frames in code by squeezing the heart's columns (like a coin turning), with a 3-px bar for the
  edge-on view and a darker back face. It added a ground shadow, a pulsing glow and a twinkle, all tunable in
  `config.display.heartPickup`. See the [changelog](changelog.md).
- **Problem found:**
  1. The first back face was the front mirrored, so the highlight jumped to the right side halfway through the turn.
     The model saw it in its own printout of the frames: every sprite in the game is lit from the top left.
  2. The first in-game screenshot showed the glow almost invisible on bright sand.
- **Change made and why:** (1) the back keeps the front's lighting and only swaps to a darker palette without the
  shine (the outline is symmetric, so nothing else changes); a test checks the highlight stays on the left.
  (2) The glow was made stronger and slightly bigger, and checked again in a second capture.

### [Art] Title art for the main menu — 2026-12-02 — alvarofeher
- **Goal:** a generated title image for the main menu, in the game's pixel-art style.
- **Tool/model:** image: Google Gemini (image generation). Integration: Claude Code (Claude Opus 5.5) in VS Code.
- **Prompt (image):** TODO (the Gemini prompt, and any earlier attempts).
- **Prompt (integration, exact):** "i added to assets a new title png for the title of the main menu"
- **Result:** Gemini delivered a 2064 x 512 **JPEG on a white background** (not a PNG, so no transparency). The model
  wrote `tools/make-title.js` (ffmpeg plus a flood fill) to cut the background out, remove the JPEG's white fringe and
  shrink the art to the 480 x 270 screen (384 x 95), then put it on the menu in place of the text title.
- **Problem found:** (1) image generators often return a white or "fake transparent" background instead of a real
  alpha channel; (2) a plain colour key would also have erased white details, so the fill starts from the border;
  (3) the first cut-out left white patches where the background shows through enclosed gaps (inside a claw, between
  leaves). The model listed the enclosed white areas, saw they were pure white while the coconut flesh is cream, and
  also removed enclosed pure-white areas of 150 px or more.
- **Change made and why:** next time, ask the generator for a transparent PNG (or a flat chroma-key colour such as
  magenta) to skip the cut-out step; the script stays for regenerating the PNG when the art changes.

### [UI] Clearer menu font — 2026-12-02 — alvarofeher
- **Goal:** make the menu options easier to read.
- **Tool/model:** Claude Code (Claude Opus 5.5) in VS Code.
- **Prompt (exact):** "make the font of the options more clear, add more pixels to each character"
- **Result:** the model hand-wrote a second glyph table at 5x7 (the classic arcade size) next to the existing 3x5 one,
  built both with the same outline code, and switched only the menu buttons to it, checking the longest label
  ("< MUSIC VOLUME: 100 >") fits the 180-200 px buttons. Tests check every glyph's size, that both fonts have the same
  characters, and that no two letters or digits are drawn the same.
- **Problem found:** (1) the first test import failed in Node because the font module loads Phaser, which needs a
  browser; the glyph tables moved to their own module. (2) The settings screenshot showed its first button over the
  new title's slogan, a layout clash from the previous change that only a screenshot revealed.
- **Change made and why:** the settings list moved down 6 px; the main and pause menus were already clear of it.

### [UI] Title at full resolution — 2026-12-02 — alvarofeher
- **Goal:** a sharper title on the main menu.
- **Tool/model:** Claude Code (Claude Opus 5.5) in VS Code.
- **Prompts (exact), in order:**
  1. "i added a new image of higher resolution" (the new file was the same 2064 x 512 art; the model measured it as
     nearly identical, SSIM 0.98, and explained that the source was never the limit).
  2. "make the title have more resolution. regenerate the image if needed"
- **Result:** the model did not regenerate the art (no image tool in this session, and the source already had more
  detail than the game could show). It found the real cap: the game renders at 480 x 270 and is enlarged by whole
  numbers, so the title was shrunk to 384 x 95 first. It built a full-size transparent PNG with the existing script
  and shows it as an `<img>` placed over the canvas at screen resolution, only on the menu.
- **Problem found:** the request assumed the image was the bottleneck; checking the pipeline showed it was the
  render resolution. A DOM image also falls outside canvas captures (F9 evidence), recorded as a known limit.
- **Change made and why:** placement is a pure function with tests (zoom 1, zoom 3, centred), and the browser check
  covered a window resize and leaving the menu.

### [Gameplay & Verification] Milestones 7 & 8: Gulag comeback & Final PvP — 2026-12-02
- **Goal:** implement and independently verify Milestones 7 (Gulag comeback system) and 8 (Final PvP arena and PvP combat symmetry) across shared simulation, Colyseus server, client rendering/HUD, and automated tests.
- **Result:**
  - Implemented `src/shared/sim/systems/gulag.js`, `GULAG_ARENA`, `PVP_ARENA`, multi-spawn `parseArena`, `world.pvp` combat symmetry across `combat.js`/`abilities.js`/`damage.js`/`bombCannon.js`/`orbitShield.js`/`thorns.js`/`lifesteal.js`, `match.js` Gulag and Final PvP phase transitions, integer-packed `arenaId`/`mapId`/`cutsceneLeft` snapshots, and `MatchRoom` + client HUD/scene/lighting integration.
  - Added `tests/unit/sim/gulag.test.js` (6 tests) and `tests/unit/sim/pvp.test.js` (9 tests), updated `tests/unit/helpers/fixtures.js`, `tests/unit/sim/match.test.js`, `tests/unit/net/spectate.test.js`, `tests/unit/net/snapshot.test.js`, and `tests/integration/server/matchRoom.test.js`.
  - Verified with `npm run smoke`: 38/38 test files passed (347/347 tests) and `vite build` succeeded in 3.54s.

### [Balance] More hearts and a Lucky charm card — 2026-12-02 — alvarofeher
- **Goal:** hearts that drop often enough to matter, and a way to build for healing.
- **Tool/model:** Claude Code (Claude Opus 5.5) in VS Code.
- **Prompts (exact), in order:**
  1. "how are hearts generated now?" (the model read the drop code and explained it: 0.2% per kill, about 1 in 500)
  2. "make hearts drop more often, also add an hability to choose that increases the heart drop rate"
- **Result:** the model estimated kills per run from the spawn formula (~900) to turn rates into hearts per run, then
  proposed 0.6% (~5 per run) and a 3-level card (x2/x3/x4). It followed the ability registry's documented recipe
  (config, ability object, registry, icon), wrote the tests first and saw them fail, and checked the card in the game.
- **Problem found:** the drop roll did not know who made the kill; it now receives the killer, so the card only
  helps its owner, which keeps online islands independent.
- **Change made and why:** balance numbers live in `config.js` with the reasoning in a comment, so the team can tune
  them after playtesting.

### [Deployment] Render: first deploy fails — 2026-12-02 — Davide Ermellino
- **Goal:** run the online game server on Render's free plan, with the page staying on GitHub Pages.
- **Tool/model:** Claude Code (Claude Opus 5.5) in the terminal.
- **Prompt (exact):** "use render.com to deploy the game in multiplayer mode online, guide me step by step and tell
  me limitation", then the Render log pasted as is.
- **Result:** before writing the guide, the model checked that the split setup works: it ran the server locally with
  `PORT` set, built the page with `VITE_SERVER_URL`, and sent a matchmaking request with a `github.io` origin to check
  CORS. The guide had the page on Pages and only the server on Render, so the server code did not have to change.
- **Problem found:** the first deploy failed with `Missing script: "start"`. The log also showed Render building an old
  commit: the merge of `main` into `deployment` was still only on the laptop, so the pushed branch had no server code.
- **Change made and why:** added `npm start`, pushed the merge, and passed the server URL to the Pages build through a
  GitHub Actions variable. Then the model checked the live site: the page's script contains the Render URL, and a
  scripted 6-player match on Render (2 clients and 4 bots) got 19.9 snapshots per second.

### [Netcode] "It is slow, laggy": measure first, then client-side prediction — 2026-12-02 — Davide Ermellino
- **Goal:** make online play on Render feel responsive, without paying for a bigger server.
- **Tool/model:** Claude Code (Claude Opus 5.5) in the terminal.
- **Prompts (exact):** "we are testing but is slow, laggy", then "my own character is moving with delay, i don't want,
  and i dont want to pay".
- **Result:** the model did not guess. It fixed `npm run bench:server` (broken since the islands got their own
  clocks) and measured: a full 6-player room costs 1-4% of one laptop core. A probe on Render showed the server clock
  at real-time speed, 63 ms ping, and gaps between updates of up to 120 ms. Conclusion: the server was not too slow.
  The delay came from the design: your own player waited for a full round trip plus a 100 ms smoothing buffer
  (about 200 ms). After the second prompt it built client-side prediction (`src/client/network/Predictor.js`). The
  client moves your player at once with the same movement code as the server, and corrects it when the server answers.
  The server now tells each client which input it last got, and at which tick.
- **Problem found (in the model's own first version):** an end-to-end test (real server and real client, with about 35
  ms of artificial delay each way) showed 44 "start over" corrections in 6 seconds, where there should be none. The
  model logged the cause and found two bugs of its own. (1) After starting over, ticks still belonging to the old input
  message were recorded again, so the next answer could never match, and the restarts chained. (2) After a correction
  dropped the confirmed ticks, a second answer about the same message was counted from the wrong tick.
- **Change made and why:** each predicted tick now remembers its place within its message. A slip of up to 3 ticks
  (network jitter) is accepted instead of starting over, and after a restart a fresh message is sent. A regression test
  for each bug was watched failing on the old code first. Result: no restarts, the player starts moving 20-30 ms after
  the key (about 170 ms or more before), and corrections stay below 3 px (median 0). A page built with prediction
  falls back to the old drawing when the server sends no acks, so a page and server deployed minutes apart still work.
- **Follow-up prompt (exact):** "ok fatto, meglio, pusha sul main" ("ok done, better, push to main"), then "e merge".
- **Problem found:** while the prediction was tested, `main` got milestones 6-8 (curses, Gulag, final PvP). The merge
  conflicted in the same three files, and a text-only fix would have compiled but been wrong: the Gulag and PvP
  worlds hold several players and share one snapshot, the map changes between arenas, and two curses change
  movement. `main` also already used the snapshot key `a` (for the arena id), which the ack had used.
- **Change made and why:** the model took `main`'s version of each file and re-applied prediction on top of it,
  instead of merging the text. The ack is now added per client, and only for the world where the input arrived.
  The predictor keeps its own map, which changes with the arena. Inverted controls are mirrored, and the
  input-delay curse is not predicted, because that delay is the point of the curse. The ack key became `ak`.


## Model limitations met so far (and how we handled them)

- **A wrong diagnosis, and a test that could not fail.** All players were dropped about 3 s after a match
  ended. The model's first explanation was close but wrong:
  - **First theory:** the room clock stops whenever no simulation loop runs. A regression test written
    for that theory passed on the unfixed code.
  - **Second attempt:** a test that ended the match by a player *leaving*. It also passed, because a
    leave ends the match outside a tick and never reaches the line that stops the loop.
  - **The real cause,** found in the Colyseus source: stopping the loop leaves a stale handle behind,
    so after the first match nothing advances the clock that Colyseus's per-second message limit reads.
  - Only a test where a player *dies during a tick* failed with the real 4002 drop. After the fix it passes.
- **Inventing content.** Writing the menu, the model filled the missing game title with one it made up.
  It caught this itself, but the lesson is the same as for the documentation: placeholders the team has
  not decided must stay placeholders.

- **Outdated knowledge of a library (Colyseus 0.18).** The model assumed, from older versions, that
  defining `onUnhandledMessage` makes the server ignore unknown messages. In 0.18 the client is
  still disconnected. A test over real WebSockets showed it. The model then read the library's
  source, kept the stricter behaviour (our client never sends unknown messages) and changed the test
  to check it. Also from the source: Colyseus always loads pm2's metrics module, which broke Vitest's
  process pool, so the server tests run in worker threads.
- **A test that passes is not proof.** The first shared-clock test passed even when the arenas ignored
  the shared clock, because they all stepped together anyway. The model broke each new rule on purpose
  to see the tests fail. That showed the gap, and a test that moves the clock directly now catches it.
- **A self-made bug the model's own check missed.** After the merge the model played a scripted online
  match and declared it working; a person found a freeze within minutes. The script only did what the
  model thought of (open the shop, pick one card), not what a player does (buy, level up twice).
  Lesson: a scripted play-through tests the path the author imagined; hand testing is still needed.
- **Stale rules survive a design change.** When the design moved from one shared PvP match to one solo run
  per island, the old "last alive wins at once" rule stayed in the code and its tests stayed green. The
  model only found it after a person reported runs ending in round 1. Lesson: when the design changes, ask
  the model to list the old rules that no longer fit, not only to add the new ones.
- **A design choice taken for a constraint.** Merging the branches, the model assumed online islands must
  share one clock and proposed a shop timeout. The person pointed out that separate islands need no shared
  clock, which made online play simpler (no timeouts) and identical to solo. Lesson: when the model says
  "this cannot work online", ask why, and check whether the reason is a rule of the game or an earlier prompt.
- **A command that would have destroyed work.** To undo those deliberate breaks, the model ran
  `git checkout -- <file>`, which would also have thrown away its own uncommitted changes to those files.
  Claude Code's safety check blocked it. The model switched to restoring from copies in a scratch folder.

- **The first version had real bugs that only tests caught.** In milestone 1 the agent's own
  unit tests failed 5 times on the first run: two because walls stopped the player 1–2 px early
  (`Math.min`/`Math.max` swapped), two because a timer leftover of 1e-17 made rolls one tick too
  long, and one because a test room had two spawns. The next run showed the fire rate was one
  tick early. Fix: we ask for tests with every system and run them before accepting.
- **Plausible code is not working code.** In the running game, a fast mouse click fired
  nothing (the click was shorter than one frame). Only playing it in a browser showed this.
  Now every milestone is played and screenshotted (`production/qa/evidence/`).
- **The test environment can lie.** A hidden browser tab pauses the game loop, so the first
  FPS reading (31 FPS) was wrong. Measured again with the tab visible: 60 FPS.
- **A false alarm from the AI's own test.** A pathfinding test failed because the player's
  new auto-fire killed the test enemy, not because pathing was broken. The agent traced it,
  fixed the test, and checked that the test still fails when pathfinding is switched off.
- **The AI invented facts in our own documentation.** When it wrote this log and the changelog, it
  filled in a motivation for the control change and a claim about playtesting that nobody had
  stated, and described a safety hook it had not checked. It reported this itself a few days
  later. Lesson: AI-written process documentation must be checked by the person it speaks for.

### [Assets & Visuals] Graphics & Art Team pass — 2026-12-02
- **Goal:** Upgrade all post-M4 placeholder icons, gameplay sprites, buff pickups, Gulag Pit and Final PvP environments, ability VFX/telegraphs, and curse overlays to the M1–M4 `improved_graphics` visual standard without touching simulation rules.
- **Tool/model:** Antigravity agentic coding assistant (planning-first workflow using `improved_graphics/` references).
- **Prompt:** User assigned the Graphics & Art Team role referencing `improved_graphics/` and requested `/plan` before execution, covering `effectArt.js`, `cardArt.js`, `sprites.js`, `BuffPickupViews.js`, `gulagPit.js`, `pvpBeach.js`, `AbilityViews.js`, and `CurseOverlay.js`.
- **Result:** Implemented all 4 visual phases across 21 client/test files; `npm run smoke` passed 43 test files (367 tests) and Vite production build ([changelog](changelog.md#2026-12-02--graphics--art-team-pass-upgraded-icons-animated-buff-pickups-gulag-pit--sunset-pvp-environments-vfx-polish--commit-pending)).
- **Problem found:** `buffOrbFrame(0)` initially placed the specular sweep at `x + y = 0`, which fell outside the rounded medallion's top-left corner; caught immediately by the new `buffPickup.test.js` unit test and fixed by offsetting the sweep range to `4..24`. Also discovered `BulletViews.js` cached bullets by `id` without checking `view.team !== b.team`, which prevented L3 `orbitShield` reflected bullets from swapping off the red enemy sprite.
- **Change made and why:** Offset `buffOrbFrame` sweep and added `promoteReflected()` in `BulletViews.js` so reflected shells switch cleanly to cyan energy projectiles in both solo and online play.

### [Mobile] Mobile browsers: plan and M1 (layout, safe areas, rotate screen) — 2026-12-16 — Shiva Gupta
- **Goal:** make the game playable in mobile Safari and Chrome with touch controls, without changing desktop play,
  built and tested locally first (nothing committed or merged).
- **Tool/model:** Claude Code (VS Code extension), Claude Opus 5.5.
- **Prompt:** a structured prompt (role, "work locally only" rules, goal, phone-testing acceptance checks, hard rules,
  context taken from the real code, what to build, milestones M1–M5, reporting). Iterations: v1 asked for the mobile
  version; v2 added "build it locally in Claude first, never merge to GitHub"; v3 added "I will test every milestone on
  my phone; a milestone is not done until I confirm it", with 11 acceptance checks.
- **Result:** the plan corrected two assumptions in the prompt: taps already work on cards (Phaser sets `buttons = 1`
  on touch), and analog movement is already supported by the sim and server, so no sim change is needed; instead the
  joystick will snap to 16 directions because `ColyseusTransport.sendInput` sends a message on every change. M1 was
  then built with tests that were seen failing on purpose (3 deliberate breaks caught) before passing.
- **Problem found:** the automatic rotate-and-pause check failed 1 run in 4. Logging showed the listener always fired;
  the test hero had died (headless Chrome ran 17 s of game in ~3 s), and a finished run is correctly not paused. The test
  now uses `?tough`; 5 of 5 passed. Also, an old dev server from another folder held port 5173, so this copy runs on 5174.
- **Change made and why:** none to the game for the flaky check (the code was right; the test was not). Waiting for the
  real-phone test of M1 before M2 (joystick, roll, pause).
- **Follow-up prompt (exact, with a phone screenshot):** "fix the bug, the game is showing in center withour full
  screenmode. The rotate your screen is fine until now."
- **Result:** the cause was a choice from the plan, not a coding error: whole-number scaling (kept for crisp pixels)
  left the game at about 60% of the phone. Phones now use fit-to-screen scaling (desktop unchanged), and supported
  browsers enter full screen on the first tap. The new tests were seen failing on a deliberate break (6 failures) first.
- **Lesson:** a rule that suits desktop (integer pixels) was the wrong default on a phone; only a real-phone test showed it.

### [Mobile] M2: touch movement and swipe roll — 2026-12-16 — Shiva Gupta
- **Goal:** the hero could not move on a phone (keyboard only). Move by dragging on the screen; replace Space with a
  long drag from left to right.
- **Tool/model:** Claude Code (VS Code extension), Claude Opus 5.5.
- **Prompt:** a structured prompt with the user's own control design, three design questions the agent had to answer
  before coding (walk vs swipe, swipe direction, where touches start), rules (local only, no sim/server change,
  tests seen failing), and a real-phone checklist.
- **Result:** plan: swipe = at least 22% of the screen width to the right within 250 ms, mostly sideways, any finger;
  the roll keeps the direction walked before the swipe. The agent warned that a swipe from the very left edge is the
  phone's own "back" gesture, which a web page cannot block. Built as a pure, tested gesture model plus a thin DOM layer.
- **Problems found:** (1) a unit test showed that after a one-finger swipe the rest of the stroke made the hero walk
  right; fixed by letting the joystick ride along with the finger until the stroke ends. (2) The pause button could
  open the menu but not close it, because while Phaser's menu is up the browser may not turn a tap into a click; it now
  reacts to pointerup. (3) Headless-Chrome checks were flaky (level-up screens at random moments, a game loop at
  uneven speed, a test touch landing on "Resume"); the checks were fixed, not the game, after finding each cause.
- **Change made and why:** see above; next is the real-phone test before M3 (talk, spectating, end-screen buttons).

### [Mobile] M3: end-screen buttons instead of R / M / Q-E — 2026-12-16 — Shiva Gupta
- **Goal:** on a phone the end screen said "R PLAY AGAIN / M MENU" and the player was stuck; put buttons for restart
  and the other options.
- **Tool/model:** Claude Code (VS Code extension), Claude Opus 5.5.
- **Prompt:** first asked for a prompt ("instead of r to restart, put a button to restart and other options"); the
  generated prompt (role, problem, 7 numbered requirements, context from the code, rules, phone checklist) was then
  pasted back and run.
- **Result:** the agent listed every key-only action (R, M, Q/E/arrows) and every "PRESS R" text, put the choice of
  buttons in a pure tested function, and made keys and buttons call the same three methods so they cannot differ.
- **Problems found:** (1) on macOS `EndButtons.js` and `endButtons.js` are the same file name, so the Phaser part became
  `EndButtonRow.js`. (2) Phaser reuses the scene object on restart, so the new "already leaving" guard had to be reset in
  `create()`, or the second run's buttons would never work. (3) Test-only issues: an online island freezes on an unpicked
  level-up card, so the check had to pick cards; online MENU goes to the lobby (as R/M always did), not the start menu.
- **Change made and why:** see above; waiting for the real-phone test.

### [Online] Reconnect after a dropped connection — 2026-12-17 — Shiva Gupta
- **Goal:** when a friend playing on a phone dropped for a moment, they were out of the match for good.
- **Tool/model:** Claude Code (VS Code extension), Claude Opus 5.5.
- **Prompt:** a structured prompt (problem with the code location, 8 requirements, a list of edge cases to handle,
  "read the installed Colyseus 0.18 source before designing, do not guess the API", rules, 8 test scenarios through
  the public link, plan first and "completed" only when every test passes).
- **Result:** the plan quoted the installed library: 0.18 has onDrop / allowReconnection / onReconnect on the server and
  automatic reconnection already on in the browser SDK, so the existing onLeave could stay as the "out for good" path.
  It also found that freezing an away player's island needs a small change in the shared rules (asked first).
- **Problems found:** (1) the existing security test caught a regression: a client kicked for a bad message (code 4002)
  got a 30 s grace; fixed. (2) A new test showed the room would close while one player was away and the other left; a
  test was added after a deliberate break went unnoticed. (3) Several browser-test failures were the tests, found with
  temporary server logging and the SDK's console: closing the SDK's own reconnect attempt, waiting on a promise that only
  settles when the room ends, polling too slowly for a 0.2 s reconnect, unpicked level-up cards freezing an island.
  (4) Cloudflare removed both quick tunnels mid-test ("Tunnel not found"): new links; quick tunnels have no uptime
  guarantee.
- **Change made and why:** see the changelog; waiting for the real-phone test.

### [Mobile] Round ROLL button (same as Space) — 2026-12-17 — Shiva Gupta
- **Goal:** a round button at the bottom centre that rolls the hero like Space, "for planting bombs".
- **Tool/model:** Claude Code (VS Code extension), Claude Opus 5.5.
- **Prompt:** a structured prompt that asked the agent to first read the code and say what rolling really does (and not
  invent a bomb feature), then 8 requirements, the placement constraints, rules and 7 tests through the public link.
- **Result:** the plan explained that rolling does not plant bombs (the Bomb cannon fires automatically) and that the
  very bottom centre is where the boss bar is drawn, so the button was raised just above it at a fixed spot.
- **Problems found:** a frame-by-frame check found the button visible for 1 of 199 frames at the start of the boss
  entrance (visibility was updated before the entrance began in the same frame); fixed. Other failures were in the tests
  (card screens hiding the button, the test protocol lifting every finger on "touch end", a dev flag skipping the menu,
  and two test heroes dying in fast mode before any curse could be offered).
- **Change made and why:** see the changelog; waiting for the real-phone test.

### [Mobile] Blank screen after rotating — 2026-12-18 — Shiva Gupta
- **Goal:** on an iPhone (Safari) the game went dark after rotating and a reload did not help; find the cause, fix it,
  and never leave a blank screen (including a lost WebGL context), desktop unchanged.
- **Tool/model:** Claude Code (VS Code extension), Claude Opus 5.5.
- **Prompt:** a structured prompt with the symptom, rules (no commit / push / deploy), and a "TEST EVERYTHING YOURSELF
  FIRST" rule: run every test through the real shared link, fix and rerun until a complete run is green, then run the
  complete set once more, and only then ask for the phone test. Two follow-up answers: "dark after rotating", "iPhone,
  Safari; reload didn't help".
- **Result:** three causes: iPhone Safari's late size readings after a turn (the layout was measured once, too early);
  a dark first load of about a minute (90 boss frames loaded before the first screen over a ~90 KB/s upload); and no
  notice if the graphics were taken away and never given back.
- **Problems found:** the self-testing found a regression from the first fix: loading the boss frames in the background
  made "Create room" fail ("seat reservation expired") on a slow line; fixed by small batches held during online play.
  Other failures were the tests (waiting for the network to go quiet while the game downloads in the background, an
  online clock only kept in solo, the arena tick restarting each round, a card auto-picker race, wrong arguments).
- **Change made and why:** see the changelog; waiting for the real-phone test.

### [Mobile] Phone wording and salesman tap — 2026-12-21 — Shiva Gupta
- **Goal:** on phones, every text should name the phone controls (drag, ROLL button, taps) instead of WASD, Space, E,
  Esc, number keys or the mouse, and the salesman should open with a tap; desktop unchanged. Then put all the mobile
  code on the team repository (branch Mobile and the Mobile/ folder on main).
- **Tool/model:** Claude Code (VS Code extension), Claude Opus 5.5.
- **Prompt:** a structured prompt listing the texts already found (menu help, HUD hint, cards, target picker, shop,
  spectator bar, pause), rules (wording only, same font, desktop unchanged, unit tests) and a "test it yourself first"
  rule: read every screen's visible text in phone-mode browsers, tap every mentioned button, twice green.
- **Result:** all phone texts now name phone controls (one module, `controlTexts.js`). The check found that phones
  could not open the shop at all (E key only); a tap on the salesman now opens it.
- **Problems found:** the online spectator screen was slow to reach in the browser check (a standing player was not
  knocked out within 3 minutes); the check now walks the player into the crabs.
- **Change made and why:** see the changelog.

