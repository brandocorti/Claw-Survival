# Changelog

The history of the **product**, newest first (format and rules: `CLAUDE.md`, section 5).
The history of the **prompts** is in [`prompt-log.md`](prompt-log.md).
(The root `CHANGELOG.md` belongs to the Claude Code Game Studios framework, not to our game.)

---

---

### 2026-12-21 — Mobile: phone texts name phone controls; tap the salesman to shop — Shiva Gupta — commit: next commit after 252a65a on branch Mobile
- **Type:** fix (mobile)
- **What changed:** on a phone or tablet no on-screen text mentions a key or the mouse any more. Start menu "How to
  play": DRAG ANYWHERE / ROLL BUTTON / TAP THE SALESMAN / TAP A CARD / PAUSE BUTTON. Run hint: "DRAG TO MOVE   ROLL
  BUTTON TO DODGE". Level-up cards: "CHOOSE A CARD - TAP IT", no [1] [2] [3] under the cards. Curse target picker: "CHOOSE
  A TARGET - TAP A NAME", names without [1], "BACK" instead of "[ESC] BACK". Shop: "BUY FOR N" and "LEAVE" instead of
  "[1] BUY FOR N" and "[E] LEAVE". Over the salesman: "TAP ME" instead of "E TALK", and **a tap on the salesman now opens
  the shop** (before, phones could not open it at all: only the E key did). A quick tap counts (under 0.35 s, moving under
  12 px); a drag across him or a tap on the ground next to him does not. Phones already had a PAUSE button, so "PAUSE"
  stays in the help. Desktop texts and keys are exactly as before.
- **Modules/files touched:** new `src/client/ui/controlTexts.js` (every control text, touch and desktop, and the tap
  test); `src/client/scenes/{MenuScene,GameScene}.js`, `src/client/ui/{Hud,CardScreen,ShopPanel}.js`,
  `src/client/entities/VendorView.js`, `src/client/systems/InputSystem.js`; test `tests/unit/ui/controlTexts.test.js`;
  browser checks in `tests/mobile-e2e/`. No change to `src/shared/` or `src/server/`.
- **Why:** phone players were told to press WASD, Space, E, Esc and number keys they do not have, and could not shop.
- **Evidence:** `npm run smoke` green (55 files, 502 tests). Browser check `tests/mobile-e2e/wording_e2e.py` on an iPhone-size
  (844x390) and a small Android-size (740x360) phone and on desktop: every screen's visible text read, no key words on
  phones, every mentioned button tapped (How to play / Back, cards, target name and BACK, PAUSE / RESUME, salesman, BUY,
  LEAVE, PLAY AGAIN, MENU), desktop texts and keys unchanged; run twice, both green.
- **Prompt log:** [Mobile: phone wording and salesman tap](prompt-log.md).

### 2026-12-18 — Mobile: no more blank screen after rotating; loading screen; graphics-loss notice — Shiva Gupta — commit: 252a65a (branch Mobile)
- **Type:** fix (mobile)
- **What changed:** (1) after a rotation the layout is measured again several times over 2 s (0, 0.1, 0.3, 0.6, 1, 2 s)
  and the orientation comes from the browser's `(orientation: portrait)` media query, because iPhone Safari reports the
  old width and height for a moment after turning; a size of 0 mid-turn is ignored. The "rotate your phone" screen and
  the game size can no longer get stuck on the old orientation. (2) The page shows a "CLAW SURVIVAL / Loading…" screen
  from the first moment, and the Crab Emperor's 90 entrance frames (~5 MB) are no longer loaded before the first screen:
  the game appears in about 4–8 s on the shared link instead of about a minute of darkness. The frames load afterwards in
  batches of 4, only on the start menu and in solo runs; batches are held in the online lobby and online matches, so
  joining a room is not starved on a slow connection (it timed out with "seat reservation expired" before). If the frames
  are not all there when the boss arrives, the entrance is skipped, never half-shown. (3) If the phone takes the graphics
  away (WebGL context lost), the game says "RESTORING GRAPHICS…"; if they do not come back in 3 s, "GRAPHICS LOST" with a
  TAP TO RELOAD button. Desktop unchanged.
- **Modules/files touched:** new `src/client/touch/settle.js`, `src/client/systems/backgroundLoad.js`,
  `src/client/ui/GraphicsLostOverlay.js`; `src/client/touch/RotateOverlay.js`, `src/client/systems/integerScaling.js`,
  `src/client/scenes/{BootScene,MenuScene,LobbyScene,GameScene}.js`, `src/client/ui/BossIntroCutscene.js`,
  `src/client/main.js`, `src/client/index.html`; tests `tests/unit/touch/settle.test.js`, `tests/unit/ui/bossIntro.test.js`.
  No change to `src/shared/` or `src/server/`.
- **Why:** on an iPhone (Safari) the game stayed dark after rotating, and a reload did not help (the reload itself sat
  on a dark screen for about a minute while the boss frames downloaded over the slow shared link).
- **Evidence:** `npm run smoke`: 54 files, 495 tests. Two complete green rounds in a row through the shared link in
  phone-mode browsers (rotation x5 on 3 phones, menu and solo, window and full screen, iPhone-style late sizes, slow and
  fast; online match; graphics lost and restored / never restored; every earlier suite; desktop). Not yet confirmed on a
  real iPhone.
- **Prompt log:** [Mobile: blank screen after rotating](prompt-log.md).

### 2026-12-17 — Mobile: round ROLL button (same as Space) — Shiva Gupta — commit: 252a65a (branch Mobile)
- **Type:** feature (mobile)
- **What changed:** on phones a round, semi-transparent ROLL button sits at the bottom centre, raised just above the
  boss health bar (fixed place, never moves in a fight). One tap = one roll, exactly like Space: same cooldown, same
  direction (where the hero walks; standing still, the auto-aim). Holding does not repeat; its ring shows the cooldown;
  short press animation and a small vibration where supported (not on iPhone). It works while the other thumb walks, and
  hides while cards, curse target, shop, pause menu, boss entrance, end screen, spectating or the rotate screen are up.
  The fast swipe still rolls too. Desktop unchanged. The touch hint now says "TAP ROLL OR SWIPE >".
- **Modules/files touched:** new `src/client/touch/rollButton.js`, `src/client/touch/{gestures,TouchInput}.js`
  (`queueRoll()`, the button), `src/client/scenes/GameScene.js`, `src/client/ui/Hud.js`, `src/client/index.html`; new
  `tests/unit/touch/rollButton.test.js`. No change to `src/shared/` or `src/server/`.
- **Why:** a quicker, easier roll on phones than the swipe. Note: rolling does not plant bombs (the Bomb cannon fires by
  itself); it dodges (0.26 s untouchable) and, with Fire roll, leaves fire.
- **Evidence:** `npm run smoke`: 53 files, 483 tests. Phone-mode browsers through a public tunnel link: 29/29 button checks
  (iPhone SE / 14 / Pixel 7 geometry, one tap = one roll, hold, cooldown, two thumbs, every hidden state frame by frame,
  desktop, online on the server and after a reconnect) plus every earlier test. Not yet confirmed on a real phone.
- **Prompt log:** [Mobile: ROLL button](prompt-log.md).

### 2026-12-17 — Online: reconnect after a dropped connection (30 s grace) — Shiva Gupta — commit: 252a65a (branch Mobile)
- **Type:** feature (online, mobile)
- **What changed:** a player whose connection drops (screen locked, app switched, weak signal, Wi-Fi to 4G) is no
  longer out at once. The server keeps their seat for 30 s (`config.net.reconnectGraceSeconds`), their own island is
  frozen meanwhile (like a card choice) and curses sent to them wait; their phone shows "RECONNECTING…" and comes back on
  its own, and the others see "RECONNECTING" next to their name (also in the lobby). After 30 s they are out as before.
  Leaving on purpose (MENU) is still immediate, and a client the server kicks for misbehaving gets no grace.
- **Modules/files touched:** `src/server/rooms/MatchRoom.js` (onDrop / onReconnect with Colyseus 0.18 allowReconnection;
  onLeave unchanged as the "out for good" path), `src/server/rooms/schema.js` (`away`), `src/shared/sim/match.js`
  (`setMatchPlayerAway`: away islands not stepped, their curses kept), `src/shared/config.js` (grace 10 -> 30 s, now
  used), `src/client/network/{reconnect.js (new), ColyseusTransport.js}` (SDK tuned for phones, no inputs while
  reconnecting, fresh start after, stale-connection check), `src/client/scenes/{GameScene,LobbyScene}.js`,
  `src/client/ui/{ReconnectOverlay.js (new), Hud.js, LobbyOverlay.js}`, `src/client/index.html`; new tests
  `tests/integration/server/reconnect.test.js`, `tests/unit/sim/matchAway.test.js`,
  `tests/unit/net/{reconnect,reconnectTransport}.test.js`.
- **Why:** on phones a short drop is normal; before, it ended the player's match for good.
- **Evidence:** `npm run smoke`: 52 files, 472 tests. Through a public tunnel link with phone-mode browsers: offline 5 s,
  page frozen + offline 8 s (backgrounded iPhone tab), a dead connection the browser missed, offline > 30 s, drop during
  a card choice, during a Gulag duel, MENU on purpose, host drop; plus every earlier solo / online / friend-link test.
  Not yet confirmed on a real phone.
- **Prompt log:** [Online: reconnect after a drop](prompt-log.md).

### 2026-12-16 — Mobile M3: buttons instead of R / M / Q-E on the end and spectating screens — Shiva Gupta — commit: 252a65a (branch Mobile)
- **Type:** feature (mobile, UI)
- **What changed:** at the end of a solo run (washed out or won) the screen shows PLAY AGAIN and MENU buttons; online
  (washed out, waiting, match over) a MENU button that leaves the room for the online lobby; while spectating, < MENU >
  along the bottom (arrows only when there is more than one player to watch). "PRESS R" is gone from every message and
  the spectator bar just says who you watch. Buttons work by tap and by mouse; desktop labels show the keys
  ("[R] PLAY AGAIN") and R, M, Q, E and the arrows still work. A button acts once (no double restart), waits 0.4 s after
  appearing, and does nothing while the pause menu is open.
- **Modules/files touched:** new `src/client/ui/{endButtons,EndButtonRow}.js`, `src/client/ui/Hud.js`,
  `src/client/scenes/GameScene.js` (keys and buttons share `playAgain`, `leaveToMenu`, `watchStep`),
  `src/client/network/spectatorList.js`, new `tests/unit/ui/endButtons.test.js`, `tests/unit/net/spectatorList.test.js`.
- **Why:** on a phone (no keyboard) the player was stuck on the end screen.
- **Evidence:** `npm run smoke`: 48 files, 443 tests. Phone-mode Chrome: iPhone SE and iPhone 14 solo (buttons 44.4 and
  46.2 CSS px high, PLAY AGAIN, a double tap restarts once, MENU), win screen, ignored while paused, desktop keys and
  clicks; online against the local server with two bots: MENU when out, < MENU > while spectating, both arrows switch
  player, MENU returns to the lobby. Not yet confirmed on a real phone.
- **Prompt log:** [Mobile M3: end-screen buttons](prompt-log.md).

### 2026-12-16 — Mobile M2: drag to walk, swipe to roll, pause button — Shiva Gupta — commit: 252a65a (branch Mobile)
- **Type:** feature (mobile)
- **What changed:** on phones the hero now moves: put a finger anywhere and drag (a floating joystick appears under
  it); lift to stop. A fast, long swipe from left to right rolls once (replaces Space), in the direction the hero was
  walking before the swipe; with two fingers you can keep walking and swipe with the other. A pause button sits in the
  top-left corner. While cards, the shop, the pause menu, the boss entrance or the end screen are up, touches go to
  them and the hero stands still. Desktop keys are unchanged.
- **Modules/files touched:** new `src/client/touch/{gestures,TouchInput}.js`, `src/client/systems/InputSystem.js`,
  `src/client/scenes/GameScene.js`, `src/client/ui/Hud.js` (touch hint), `src/client/index.html` (control styles),
  new `tests/unit/touch/gestures.test.js`. No change to `src/shared/` or `src/server/`.
- **Why:** the game only read the keyboard, so the hero could not move on a phone.
- **Evidence:** `npm run smoke`: 47 files, 429 tests. Touch tests in phone-mode Chrome with real touch events: 15/15
  checks in the last two runs (walk, stop, no accidental roll, one roll per swipe, two fingers, pause, desktop keys).
  Not yet confirmed on a real phone.
- **Prompt log:** [Mobile M2: touch movement and swipe roll](prompt-log.md).

### 2026-12-16 — Mobile M1: phone layout, safe areas and "rotate your phone" — Shiva Gupta — commit: 252a65a (branch Mobile)
- **Type:** feature (mobile)
- **What changed:** on phones the game now fills the screen without zooming, scrolling, bouncing or text selection,
  stays clear of the notch and home bar, and rescales when the address bar moves or the phone rotates. Held upright,
  a "rotate your phone" screen covers the game and a solo run pauses itself. Desktop looks and scales exactly as before.
- **Modules/files touched:** `src/client/index.html`, `src/client/main.js`, `src/client/systems/integerScaling.js`,
  `src/client/scenes/GameScene.js`, new `src/client/touch/{layout,isTouch,RotateOverlay}.js`,
  new `tests/unit/touch/layout.test.js`.
- **Why:** first milestone of making the game playable in mobile Safari and Chrome (see the prompt log).
- **Evidence:** `npm run smoke`: 46 files, 397 tests passing (386 before + 11 new), build OK. Headless Chrome with phone
  sizes: desktop 1280×720 still 960×540; iPhone 14 landscape 640×360; iPhone SE 480×270; Pixel 7 731×411; portrait shows
  the rotate screen; rotating during a solo run paused it 5 of 5 times. Not yet confirmed on a real phone.
- **Fix after the first phone test:** the game showed small in the middle of the phone (whole-number scaling could not
  reach the next step). Touch devices now scale to the largest size that fits (fractions allowed), so the game fills
  the phone's height (iPhone 14: 693×390 instead of 640×360). Android Chrome and iPad also go full screen on the first
  tap (Settings can turn it off); iPhone Safari has no full-screen mode for pages, so the toggle is hidden there.
  New `src/client/touch/fullscreen.js`; 8 more tests (405 in total).
- **Prompt log:** [Mobile browsers: plan and M1](prompt-log.md).

### 2026-12-02 — Graphics & Art Team pass: upgraded icons, animated buff pickups, Gulag Pit & Sunset PvP environments, VFX polish — commit 07594c5
- **Type:** assets, feature (visual)
- **What changed:**
  - **Icons & card art:** Upgraded all 15 11×11 icons in `effectArt.js` (6 timed buffs + 9 curses) and `orbitShield` / `bombCannon` in `cardArt.js` to M1–M4 shaded pixel art with top-left specular highlights, keeping purple strictly reserved for curses.
  - **Animated buff pickups & gameplay sprites:** Added `buffPickupArt.js` (8-frame shimmering golden medallion, ground glow, and twinkle) and upgraded `BuffPickupViews.js` to match `heartPickupArt.js`; upgraded `sprites.js` with multi-frame `orbitShield`, `bomb`, 4-frame `shieldAura`, 3-frame `seagull`, 3-frame `jamSpark`, `lavaRock`, `reflectedBullet`, and `gulagRock`.
  - **Distinct Gulag & Final PvP environments:** Added `gfx/gulagPit.js` (dark basalt flagstones, 3/4 dungeon walls, central iron ember grate, flickering north-wall torches) and `gfx/pvpBeach.js` (golden-crimson sunset beach, open north horizon bay, and animated bobbing Rescue Ship with searchlight beacon), wired through `MapView.js`, `lighting.js`, `Minimap.js`, and `?arena=gulag|pvp` dev shortcuts in `devOptions.js`.
  - **VFX & curse overlay polish:** Upgraded `AbilityViews.js` (expanding volcano danger telegraph + falling `lavaRock` ember trail, parabolic bomb fuse spark/smoke trail, L3+ reflected shell glow + parry rings), fixed `BulletViews.js` so reflected enemy bullets swap in-place to `reflectedBullet` + cyan glow/trail, added persistent `lavaCrater` decals in `juice.js`, upgraded `EffectsSystem.js` (lava sparks, animated gull/jam, teleport rift bolt), and enhanced `CurseOverlay.js` + `PlayerView.js` (drifting `fogOfWar` mist layers, corner `invertControls` chevrons + overhead icon, `inputDelay` edge pulse + lag-echo afterimage, and `randomTeleport` warp flash).
- **Modules/files touched:** `src/client/art/{buffPickupArt,cardArt,effectArt,sprites}.js`, `src/client/entities/{AbilityViews,BuffPickupViews,BulletViews,MapView,PlayerView}.js`, `src/client/gfx/{gulagPit,pvpBeach,juice,lighting}.js`, `src/client/systems/EffectsSystem.js`, `src/client/ui/{CurseOverlay,Minimap}.js`, `src/client/scenes/{BootScene,GameScene}.js`, `src/client/devOptions.js`, `src/shared/config.js`, `tests/unit/art/{art,buffPickup}.test.js`.
- **Evidence:** `npm run smoke` passed all 43 test files (367 tests) and Vite production build (`dist/` built in 3.55s).
- **Prompt log:** [Graphics & Art Team pass](prompt-log.md#assets--visuals-graphics--art-team-pass--2026-12-02).

### 2026-12-02 — Fix: the curse test that blocked every deploy — Davide Ermellino — commit 401d69d
- **Type:** fix
- **What changed:** the integration test "a client can pick a curse card with targetId" now checks the curse on the
  bot (`recentCurses`) instead of patching `world.events.push`. Since the curses merge it failed on every GitHub
  run, so the public site was stuck on the 17:02 version.
- **Modules/files touched:** `tests/integration/server/matchRoom.test.js`.
- **Why:** every snapshot (each 50 ms) replaces `world.events` with a new array (`drainEvents`). The patched push
  stopped seeing events, so the test passed only on machines fast enough to deliver the curse before the next
  snapshot. With a 100 ms pause added, the old test fails with the same error GitHub showed; the new one passes.

### 2026-12-02 — Online: your own player moves at once (client-side prediction) — Davide Ermellino — commit 0ed2660
- **Type:** feature
- **What changed:** online, your own player now reacts to the keys immediately instead of about 200 ms later. The
  client predicts its own movement with the shared movement code, and the server's answer corrects it smoothly.
  Enemies and other players are drawn as before. Snapshots now carry an input ack and the roll and speed values that
  prediction needs. The `bench:server` tool works again.
- **Modules/files touched:** `src/client/network/Predictor.js` (new), `src/client/network/ColyseusTransport.js`,
  `src/shared/net/snapshot.js`, `src/server/rooms/MatchRoom.js`, `src/shared/config.js` (`net.prediction`),
  `tools/bench-match.js`, `tests/unit/net/predictor.test.js`, `tests/unit/net/predictionTransport.test.js`.
- **Why:** testing on Render's free plan felt laggy. Measured: the server keeps up; the delay was the round trip plus
  the smoothing buffer, which every key press waited for.
- **Evidence:** 299 tests pass. End-to-end against a real server with about 70 ms of round trip and jitter: movement
  starts 20-30 ms after the key, no restarts, corrections under 3 px. Browser check of a local online match:
  `production/qa/evidence/2026-12-02_client-prediction-online-match.jpg`. Not yet played on Render by a person.
- **Merged with milestones 6-8:** the Gulag and the final PvP arena hold several players and one snapshot is
  sent to all of them, so the ack is added per client (`withAck`) and only for the world the input was made in.
  Prediction switches maps when you enter the Gulag or PvP, mirrors the inverted-controls curse, and is off
  during the input-delay curse (that delay is the curse).
- **Known limits:** enemies and bullets are still drawn about 100 ms plus half the ping in the past, so near
  them your player is slightly "ahead" of what you see. Your own shots leave from the server's position, a few
  pixels behind a moving player. `net.prediction.enabled: false` turns the feature off.
- **Prompt log:** [Netcode: measure first, then client-side prediction](prompt-log.md)

### 2026-12-02 — Hearts drop more often; new "Lucky charm" card — alvarofeher — commit a2645ac
- **Type:** feature, balance
- **What changed:**
  - Hearts now drop from 0.6% of kills instead of 0.2%: about 5 per full run (~900 kills) instead of about 2.
  - New level-up card **Lucky charm** (3 levels): hearts drop 2x, 3x, then 4x as often from your own kills
    (about 20 per run at level 3). Icon: a four-leaf clover with a heart.
  - Only the killer's charm counts, so online it helps only its owner; self-destructing enemies still drop nothing.
- **Modules/files touched:** `src/shared/config.js` (`drops.heartChance`, `abilities.heartLuck`),
  `src/shared/content/abilities/` (`heartLuck` in `statBoosts.js`, registered in `index.js`),
  `src/shared/sim/systems/abilities.js` (`heartDropMultiplier` stat), `src/shared/sim/systems/pickups.js` and
  `damage.js` (the drop roll uses the killer), `src/client/art/cardArt.js` (icon),
  `tests/unit/sim/shop.test.js`, `tests/unit/helpers/fixtures.js`.
- **Why:** at 0.2% hearts were too rare to plan around; the card makes healing a build choice.
- **Evidence:** `production/qa/evidence/*_lucky-charm-card.png`; the two new tests failed before the change; 303 tests pass.
- **Prompt log:** [More hearts and Lucky charm](prompt-log.md#balance-more-hearts-and-a-lucky-charm-card--2026-12-02--alvarofeher).

### 2026-12-02 — Milestones 6, 7 & 8: Curses & sabotage, Gulag comeback, and Final PvP — commit eeaac5e
- **Type:** feature
- **What changed:**
  - **Curses & sabotage (Milestone 6):** Added 9 online debuffs (`slow`, `invertControls`, `fogOfWar`, `drunkAim`, `inputDelay`, `randomTeleport`, `extraEnemies`, `weaponJam`, `seagullSteal`) offered on level-up, rival target picking in `CardScreen`, queued delivery when the target island is paused, `recentCurses` kill-credit compensation (`bonusXp`, `freeCardPicks`), `MSG.feed` broadcasts, `CurseOverlay` (fog mask, badges, toasts, killfeed), and purple 11×11 effect icons.
  - **Gulag comeback system (Milestone 7):** First-time island death sends an eligible player to the Gulag (`inGulag: true`, `gulagUsed: true`) in `'survival'` mode on `GULAG_ARENA` (`gulag-pit`). Surviving `soloSurvivalSeconds` returns the player to their island (`returnHealthFraction` health, `returnGraceSeconds` invulnerability, `gulagWon`); dying in Gulag eliminates permanently (`gulagLost`). A second dead player entering while survival is active clears enemies and upgrades the pit to a 1v1 `'duel'` where the winner returns and the loser is permanently eliminated. Second island death (`gulagUsed === true`) eliminates immediately without re-entering Gulag, and `closeGulag` closes the pit when Final PvP begins.
  - **Final PvP & PvP combat symmetry (Milestone 8):** When 2+ players beat their Crab Emperor, `match.phase` transitions `'waves' -> 'pvpCountdown' -> 'pvp'` on `PVP_ARENA` (`pvp-beach`), cloning island builds, clearing curses, and applying `healBefore` until the last survivor wins (`'over'`). When only 1 player beats the Crab Emperor (others eliminated), that player wins directly without PvP. In `world.pvp === true`, auto-aim, player bullets, `homing`, `bombCannon`/`queueExplosion` (with `ignorePlayerId`), `orbitShield` (L1–L2 block, L3+ reflect), `orbitCoconuts`, `fireTrail`, `thorns` (`pvpDamage`, non-recursive), and `lifesteal` (`onRivalDamaged`) operate symmetrically against rival players.
  - **Server, network & client:** Snapshots encode `arenaId`, `mapId` (`ARENA_IDS` index), and `cutsceneLeft` as integer wire values; `MatchRoom` streams Gulag (`arenaId: 'gulag'`) and Final PvP (`arenaId: 'pvp'`) snapshots and syncs `inGulag`/`gulagUsed` in `PlayerSummary`; `ColyseusTransport`, `GameScene`, `PlayerView`, `lighting.js`, `EffectsSystem`, `CurseOverlay`, and `Hud.js` handle arena transitions, presets, 6-color player rings, curse UI, and Gulag/PvP HUD states.
- **Modules/files touched:**
  - Shared/sim: `src/shared/config.js`, `src/shared/protocol.js`, `src/shared/sim/map.js`, `src/shared/sim/world.js`, `src/shared/sim/match.js`, `src/shared/sim/entities/player.js`, `src/shared/sim/systems/{abilities,cards,combat,damage,effects,gulag,movement}.js`, `src/shared/content/arenas/{gulag,pvpBeach,index}.js`, `src/shared/content/abilities/{bombCannon,orbitShield}.js`, `src/shared/content/effects/{index,thorns,lifesteal}.js`, `src/shared/content/effects/curses/*.js`, `src/shared/net/{bot,messages,snapshot,spectate}.js`.
  - Server & client: `src/server/rooms/{schema,MatchRoom}.js`, `src/client/network/ColyseusTransport.js`, `src/client/art/{effectArt,sprites}.js`, `src/client/entities/PlayerView.js`, `src/client/gfx/lighting.js`, `src/client/systems/EffectsSystem.js`, `src/client/scenes/GameScene.js`, `src/client/ui/{CardScreen,CurseOverlay,Hud}.js`.
  - Tests: `tests/unit/helpers/fixtures.js`, `tests/unit/art/art.test.js`, `tests/unit/sim/curses.test.js` (new), `tests/unit/sim/gulag.test.js` (new), `tests/unit/sim/pvp.test.js` (new), `tests/unit/sim/match.test.js`, `tests/unit/net/spectate.test.js`, `tests/unit/net/snapshot.test.js`, `tests/integration/server/matchRoom.test.js`.
- **Evidence:** `npm run smoke` passed all 38 test files (347 tests) and Vite production build (`dist/` built in 3.54s).
- **Prompt log:** [Milestones 6, 7 & 8: Curses, Gulag & Final PvP](prompt-log.md#gameplay--verification-milestones-7--8-gulag-comeback--final-pvp--2026-12-02).

### 2026-12-02 — Main menu title at full screen resolution — alvarofeher — commit (pending)
- **Type:** feature (UI)
- **What changed:** the menu title is now drawn at the screen's real resolution (about 1150 px wide on a 1440 px
  window) instead of being shrunk to 384 game pixels and enlarged, so its rivets, cracks and slogan are sharp. It
  follows the canvas on every window resize and is removed when the menu closes. The small in-canvas copy stays as
  the fallback until the sharp image has loaded.
- **Modules/files touched:** `src/client/ui/TitleOverlay.js` (new: an `<img>` placed over the canvas),
  `src/client/scenes/MenuScene.js`, `assets/title/claw-survival-title-hd.png` (new, 2064 x 512, made by
  `tools/make-title.js`), `assets/title/README.md`, `tests/unit/ui/titleOverlay.test.js` (new).
- **Why:** the game renders at 480 x 270, so any image inside it is capped at that detail; a higher-resolution
  source alone could not help.
- **Known limit:** F9 evidence captures read the canvas only, so they show the menu without the title; use a
  browser screenshot for the menu.
- **Evidence:** `production/qa/evidence/*_menu-title-hd*.png` (1440 x 810, and after resizing to 1100 x 700);
  294 tests pass.
- **Prompt log:** [Title at full resolution](prompt-log.md#ui-title-at-full-resolution--2026-12-02--alvarofeher).

### 2026-12-02 — Clearer menu buttons: a larger 5x7 pixel font — alvarofeher — commit (pending)
- **Type:** feature (UI)
- **What changed:** the buttons of the main menu, the settings and the pause menu now use a new 5x7 pixel font
  (before: the tiny 3x5 HUD font), with the same dark outline. The HUD and the help text keep the small font. The
  settings list moved down 6 px so its first button no longer covers the title's slogan.
- **Modules/files touched:** `src/client/art/fontGlyphs.js` (new: both glyph tables), `src/client/art/pixelFont.js`
  (one builder for both fonts; `addPixelText(..., { large: true })`), `src/client/ui/MenuList.js`,
  `src/client/scenes/MenuScene.js`, `tests/unit/art/pixelFont.test.js` (new).
- **Why:** the 3x5 letters were hard to read, especially M, N, W and similar shapes.
- **Evidence:** `production/qa/evidence/*_menu-font-large-{main,pause,settings}.png`; 292 tests pass.
- **Prompt log:** [Clearer menu font](prompt-log.md#ui-clearer-menu-font--2026-12-02--alvarofeher).

### 2026-12-02 — Generated title art on the main menu — alvarofeher — commit (pending)
- **Type:** assets, feature
- **What changed:** the main menu shows the new "CLAW SURVIVAL" title art (crab claws, jungle, slogan) instead of the
  pixel-font title and subtitle. If the image cannot load, the old text title is shown.
- **Modules/files touched:** `assets/title/` (new: source JPEG, game PNG, README), `tools/make-title.js` (new),
  `src/client/scenes/BootScene.js`, `src/client/scenes/MenuScene.js`, `src/shared/config.js` (`display.menuTitleY`).
- **Why:** a stronger first impression than the plain pixel text.
- **Evidence:** `production/qa/evidence/*_menu-title-image.png`; 288 tests pass.
- **Prompt log:** [Title art for the main menu](prompt-log.md#art-title-art-for-the-main-menu--2026-12-02--alvarofeher).

### 2026-12-02 — Game server on Render (first deploy) — Davide Ermellino — commit (pending)
- **Type:** feature (deployment)
- **What changed:** `main` (online play) is merged into `deployment`, and `npm start` now starts the game
  server, so Render can run it as a free web service. The page stays on GitHub Pages and will connect to the
  Render server through `VITE_SERVER_URL` (not wired into the Pages workflow yet).
- **Modules/files touched:** `package.json` (`start` script), merge of `main` (only `docs/changelog.md` and
  `docs/prompt-log.md` conflicted; all entries kept).
- **Why:** the first Render deploy failed with `npm error Missing script: "start"`, and the pushed `deployment`
  branch did not contain the server yet (the merge was only local).
- **Evidence:** `npm run smoke` passes (285 tests, build OK). Locally, the server listens on `PORT`, and a
  matchmaking request with a `github.io` origin gets the right CORS headers. Not yet verified on Render.
- **Prompt log:** none yet.

### 2026-12-02 — Bigger, spinning heart pickups — alvarofeher — commit (pending)
- **Type:** feature (visual)
- **What changed:** hearts dropped by enemies are now a big shaded pixel heart (13 x 11, about twice the HUD heart)
  that spins around its vertical axis like the coins (front, turning, edge-on, darker back). They float over a ground
  shadow, sit on a pulsing red glow and twinkle now and then, so they are easy to spot on bright sand. Their
  animation follows the world clock, so they freeze with the game. Picking them up works as before.
- **Modules/files touched:** `src/client/art/heartPickupArt.js` (new: spin frames, glow, twinkle),
  `src/client/entities/PickupViews.js`, `src/client/scenes/BootScene.js`, `src/shared/config.js`
  (`display.heartPickup`), `tests/unit/art/heartPickup.test.js` (new). The HUD hearts are unchanged.
- **Why:** the old pickup reused the small 7 x 6 HUD heart and was easy to miss among coins and gems.
- **Evidence:** `production/qa/evidence/2026-12-02-14-16-31_heart-pickup-spin.png`; 292 tests pass.
- **Prompt log:** [Spinning heart pickups](prompt-log.md#art-bigger-spinning-heart-pickups--2026-12-02--alvarofeher).

### 2026-11-30 — Online play lands on main — alvarofeher — commit (pending)
- **Type:** feature (merge of `tryingOnline` into `main`)
- **What changed:** `main` now has everything from the online branch: online rooms with codes and bots, one
  island per player, spectating once out, playing over the internet (`npm run online`), plus the Crab Emperor
  entrance animation and the "HIT!" pop-up. Solo play is unchanged apart from the boss entrance.
- **Modules/files touched:** see the entries below from 2026-11-25 to 2026-11-30; this merge only joined the docs
  (both branches' entries kept) with the rename to Claw Survival from `main`.
- **Why:** the online work was tested and ready for the rest of the team to build on.
- **Evidence:** `npm run smoke` and a headless Chrome play-through after the merge (see the 2026-11-30 entry below).
- **Prompt log:** [Online play lands on main](prompt-log.md#merge-online-play-lands-on-main--2026-11-30--alvarofeher).

### 2026-11-30 — Merge the boss entrance and "HIT!" pop-up into the online branch; the entrance freezes online islands too — alvarofeher — commit (pending)
- **Type:** feature + fix (merge of `bossPresentationScreenTest` into `tryingOnline`)
- **What changed:**
  - The online branch now has the generated Crab Emperor entrance animation and the comic "HIT!" pop-up.
  - While the entrance plays (3.3 s), the player's island is frozen, **solo and online**: nothing moves, the
    hero cannot move or be hurt, and play resumes when the animation fades out. Only that player's island
    stops; the other online players keep playing. The camera no longer leans toward the pressed keys meanwhile.
  - The entrance now plays with any look (`?classic` too), because the freeze no longer depends on it.
- **Modules/files touched:** `src/shared/sim/world.js` (`cutsceneLeft`: `stepWorld` holds the arena, input
  included), `src/shared/sim/systems/spawner.js` (`introCutsceneSeconds`, set when the final boss appears),
  `src/shared/config.js` (`finalBoss.introCutscene.frames`), `src/client/scenes/GameScene.js` and
  `src/client/scenes/BootScene.js` (merge conflicts), `tests/unit/sim/bossIntroHold.test.js` (new).
- **Why:** on the boss branch the client froze the game by not stepping its local simulation. Online the server
  runs each island, so that freeze would only have hidden the boss and the enemies' attacks from the player.
  Moving the hold into the shared simulation makes the server freeze the island the same way it does for the
  shop and the card choice.
- **Evidence:** 285 tests pass; the new "freezes the arena" test failed with the hold disabled, then passed.
  Played in headless Chrome after the merge (19/19 checks, no page errors): the start menu; a solo `?boss` run
  (world time and hero position unchanged while holding a direction during the entrance, then play resumes);
  the same with `?classic`; Esc during the entrance pauses it and resumes it; an online match against a bot
  on a real game server (8 s match, extra hearts, set only in a throwaway QA script), where the server froze
  the island during the entrance (time 11.0 to 11.0, no damage) and the duel ran afterwards. Screenshots:
  `production/qa/evidence/2026-11-30-11-41-*_merge-qa-*.png`. The only console error is a missing `favicon.ico`.
- **Prompt log:** [Merge the boss entrance into the online branch](prompt-log.md#merge-boss-entrance-into-the-online-branch-freeze-on-the-server--2026-11-30--alvarofeher).

### 2026-11-27 — Online: players who are out watch the others — alvarofeher — commit (pending)
- **Type:** feature
- **What changed:** online, a player who is out (or who beat the boss and waits) sees "WASHED OUT" for 2 s, then
  watches another player still playing: their island, hearts, level, boss bar and screen shake. Q / E (or the
  arrow keys) switch between the players still playing; a bar shows `WATCHING ANA 2/3  Q < > E  M MENU`. When the
  watched player's run ends, the watcher sees the end for 1.5 s and moves on to the next one. Level-up cards and
  the shop of the watched player never open on the watcher's screen. When the match ends, the usual winner screen
  shows with the watcher's own numbers.
- **Modules/files touched:** `src/shared/net/spectate.js` (new: who may watch, who can be watched, cycling),
  `src/shared/net/messages.js` (`spectate` message and its check), `src/server/rooms/MatchRoom.js` (who watches
  whom; each island is encoded once and sent to its owner and its watchers), `src/client/network/ColyseusTransport.js`
  (the island on screen; the snapshot buffer starts over on a switch; no input while watching),
  `src/client/network/spectatorList.js` (new), `src/client/scenes/GameScene.js`, `src/client/ui/Hud.js`,
  `src/shared/config.js` (`net.spectateDelaySeconds`, `net.spectateSwitchSeconds`); tests in
  `tests/unit/net/spectate*.test.js`, `tests/unit/net/messages.test.js`, `tests/integration/server/matchRoom.test.js`.
- **Why:** a player who died early had nothing to do but wait for the winner screen.
- **Evidence:** `production/qa/evidence/2026-11-27-16-02-*_spectate-*.png` (a real online match against 3 bots:
  playing, washed out, watching, switching, the watched bot going out). 274 tests pass.
- **Known limits:** the map's crushed rocks and ground debris are drawn from your own island, not the watched one.
- **Prompt log:** [Spectating](prompt-log.md#online-spectating-for-players-who-are-out--2026-11-27--alvarofeher).

### 2026-11-27 — Online: every island plays the whole run up to the Crab Emperor; solo works after online — alvarofeher — commit (pending)
- **Type:** fix + rule change
- **What changed:**
  - Online, each island now plays the whole solo run: 5 rounds, then its own Crab Emperor. Before,
    the match ended for everyone as soon as only one player was alive (often during round 1), and
    online islands skipped the final boss.
  - A player who dies or leaves is out; the others play on. The match ends once every run is over.
    Winner: whoever beat the boss (most kills if several); if nobody did, whoever lasted longest.
    Alone, only beating the boss wins. Beating the boss first shows "YOU SURVIVED! Waiting for the others".
    (The PvP final can later go between "every run is over" and the winner.)
  - "Start run" after an online match starts a normal solo run again.
- **Modules/files touched:** `src/shared/sim/match.js` (no `finale: 'external'`, `checkFinished` and
  `pickWinner` replace `checkLastAlive`, summary field `bossBeaten` replaces `wavesDone`),
  `src/server/rooms/schema.js`, `src/server/rooms/MatchRoom.js`, `src/client/ui/Hud.js`,
  `src/client/scenes/MenuScene.js`, `src/client/scenes/GameScene.js`, `src/client/ui/PauseMenu.js`,
  `tests/unit/sim/match.test.js`, `tests/integration/server/matchRoom.test.js`.
- **Why:** the "last alive wins at once" rule came from the first online design (a shared PvP match);
  with one solo run per island it cut runs short. The solo bug: Phaser reuses a scene's last start data
  when `scene.start('Game')` gets none, so the menu restarted the game in online mode with the closed room.
- **Prompt log:** [Ends after one round; no solo after online](prompt-log.md#bug-it-finishes-after-one-round--2026-11-27--alvarofeher).

### 2026-11-27 — Fix: online the screen froze while shopping or picking cards — alvarofeher — commit (pending)
- **Type:** fix
- **What changed:** while your island is frozen (salesman or card choice), the screen now keeps
  updating: a purchase shows at once, and the second card choice of a double level-up replaces the first.
- **Modules/files touched:** `src/shared/net/snapshot.js` (each snapshot also carries the server's
  clock), `src/server/rooms/MatchRoom.js`, `src/client/network/ColyseusTransport.js`,
  `tools/bench-bandwidth.js`, `tests/unit/net/frozenIsland.test.js` (new), `tests/unit/net/snapshot.test.js`.
- **Why:** snapshots were stamped with the island's own time, which stops while it is frozen. The
  client drops a snapshot that is not newer than the last one (a late duplicate), so it dropped every
  update while you shopped. Bug introduced by the merge below. The client now orders snapshots by the
  server's clock and animates with the island's time.
- **Prompt log:** [It gets frozen](prompt-log.md#bug-it-gets-frozen--2026-11-27--alvarofeher).

### 2026-11-27 — Online meets main: salesman, menu and graphics online; one clock per island — alvarofeher — commit (pending)
- **Type:** feature (merge of `main` into `tryingOnline`)
- **What changed:**
  - Online play now has everything from `main`: the salesman, coins and hearts, the start menu,
    settings, music, the pause menu and the graphics upgrade. Solo plays exactly as on `main`.
  - **Each island has its own clock.** Picking a level-up card or talking to the salesman freezes
    only your own island, as in solo; the other players keep playing. The 10-second card auto-pick is gone.
  - Players can now be in different rounds. Whoever finishes the waves first sees "waiting for the
    other players"; the match moves on once everyone has finished or is out.
  - The salesman's "How is everyone?" table and the HUD list show each player's own round.
  - Flow: the start menu has **Play online**, which opens the lobby; the lobby's "Play solo" became
    "Back to menu". `?online` opens the lobby straight away (`?online&fast` for a 100 s online match);
    a `?room=CODE` link still does.
  - Online the pause menu says the game does not stop, has no restart, and "Leave the match" leaves the room.
- **Modules/files touched:** `src/shared/sim/` (`world.js`, `match.js`, `systems/spawner.js`,
  `systems/cards.js`), `src/shared/net/` (`snapshot.js`, `messages.js`), `src/server/rooms/`
  (`MatchRoom.js`, `schema.js`), `src/client/network/ColyseusTransport.js`, `src/client/scenes/`
  (`GameScene.js`, `BootScene.js`, `MenuScene.js`, `LobbyScene.js`, `main.js`), `src/client/ui/`
  (`Hud.js`, `CardScreen.js`, `PauseMenu.js`, `LobbyOverlay.js`), `src/client/devOptions.js`,
  `src/shared/config.js` (removed `net.cardTimeoutSeconds`), tests in `tests/unit/` and
  `tests/integration/server/` (`cardTimeout.test.js` replaced by per-island tests in `match.test.js`).
- **Why:** the two branches had grown apart (7 files in conflict). The online branch shared one clock
  between all islands, so it could never pause, which clashed with `main`'s salesman, which pauses the
  game. Since every player is on their own island, nothing needs a shared clock.
- **Evidence:** 255 tests pass (`npm run smoke`); a two-browser online match was played headless and
  captured in `production/qa/evidence/2026-11-27-13-4*_m5-merge-*.png` (shop and card choice frozen
  on one island while the other ran on; host in round 1 while the guest was in round 2).
- **Prompt log:** [Merge main into the online branch](prompt-log.md#merge-main-into-the-online-branch-one-clock-per-island--2026-11-27--alvarofeher).

### 2026-11-25 — Play with friends over the internet (`npm run online`) — alvarofeher — commit 2c43ab1
- **Type:** feature
- **What changed:** `npm run online` starts the game server, the client and a free Cloudflare quick
  tunnel, then prints a public `https://….trycloudflare.com` link. Anyone on any network opens it and
  joins the room. The browser now reaches the game server through `/colyseus` on the page's own
  address, so localhost, Wi-Fi and tunnel all use the same code path.
- **Modules/files touched:** `vite.config.js` (proxy, `allowedHosts`, `host`, `strictPort`),
  `src/client/network/serverUrl.js` (new, moved out of `LobbyScene`), `src/shared/config.js`
  (`net.proxyPath`), `tools/online.js` (new), `package.json` (`online`),
  `tests/unit/net/serverUrl.test.js` (new), `README.md`.
- **Why:** before this, only players on the same Wi-Fi could join, and university Wi-Fi often blocks
  devices from talking to each other.
- **Prompt log:** [Play across the internet with a Cloudflare tunnel](prompt-log.md).

### 2026-11-25 — Play online in the browser: menu, lobby, room codes, own island each — alvarofeher — commit 2c43ab1
- **Type:** feature
- **What changed:**
  - The game now opens on a menu: play solo, create a room, or join one with a 4-character code
    or a `?room=CODE` link. Solo dev shortcuts (`?round=3`, `?boss`…) still skip the menu.
  - The lobby lists the players; only the host sees Add bot, Remove bot and Start.
  - Online, each player plays their own island, drawn from server snapshots 20 times per second
    and smoothed between them. The HUD lists the other players (name, level, or OUT).
  - Card choices don't pause online: shorter cards along the bottom edge, with an auto-pick countdown.
  - End screens: "WASHED OUT" when you are out, then "YOU WIN!" or "<NAME> WINS" for everyone.
    R returns to the menu.
- **Modules/files touched:** `src/client/` (new `LobbyScene`, `ColyseusTransport`, `SnapshotBuffer`,
  `LobbyOverlay`; changed `GameScene`, `Hud`, `CardScreen`, pixel font), `src/shared/net/snapshot.js`
  (new), `src/server/` (snapshots, match length in the room state), `src/shared/sim/systems/damage.js`,
  `tools/bench-bandwidth.js`, `package.json` (`dev:lan`, `bench:bandwidth`).
- **Why:** milestone 5, online prompt v2, step 3.
- **Fixed on the way (found by playing in the browser, not by the tests):**
  - The guest's timer showed the 5-minute match while the host's `?fast` match lasted 100 s.
    The server now sends the match length.
  - Every player was disconnected a few seconds after the match ended (see the prompt log).
  - A player who died with a card choice open kept seeing the cards over the end screen.
  - Each fix has a regression test, seen failing first.
- **Evidence:** 191 tests pass. Two headless Chrome tabs created and joined a room by code and started the
  match. Both showed the same clock and the same timer, with different enemies, and entered round 2 on the
  same tick (20.25 s). Choosing a card did not stop the clock, and pressing 1 picked the card. After the
  match both stayed connected and saw the same winner. No console errors. Bandwidth per client, measured on
  the bytes Colyseus sends (`npm run bench:bandwidth`): 13 KB/s in round 1, 38 KB/s in round 5, 97 KB/s
  worst case. Screenshots: `production/qa/evidence/2026-11-25-19-5*_m5-*` (the `m5-bug-*` ones show
  the bugs before the fixes).
- **Prompt log:** [v2 run: step 3](prompt-log.md#multiplayer-v2-run-step-3-browser-client--2026-11-25--alvarofeher).

### 2026-11-25 — Online server: own arenas on one shared clock, plus test bots — alvarofeher — commit 2c43ab1
- **Type:** feature
- **What changed:** a game server (`npm run server`, port 2567). A host creates a room with a 4-character
  code, others join with it, and the host starts with 2 to 6 players (bots count). Every player gets
  their own arena on the server, and all arenas read one match clock, so everyone is in the same round.
  Online, a card choice no longer pauses the game: after 10 s a random card is picked. When at most one
  player is alive the match ends. The host can add bots (`bots: N`), which walk randomly and pick random
  cards. Not playable in the browser yet: the client side is step 3. Solo is unchanged.
- **Modules/files touched:** `src/server/` (new), `src/shared/sim/match.js` (new), `src/shared/net/` (new),
  `src/shared/sim/systems/` (cards, spawner, damage: new options, solo defaults unchanged),
  `src/shared/config.js` (`net` section), `tools/`, `vitest.config.js`, `package.json` (Colyseus 0.18,
  Node 22 or newer).
- **Why:** milestone 5, online prompt v2, step 2.
- **Evidence:** 179 tests pass (134 old, 37 new unit tests, 8 tests against a real server over
  WebSockets). Four rules were broken on purpose (shared clock, no pause, timeout, last alive) and the tests
  caught each one. Server cost: 6 arenas with 462 enemies take 0.60 ms per tick on average, 1.50 ms at the
  99th percentile; the budget is 16.67 ms (`npm run bench:server 6 5 stress`).
- **Prompt log:** [v2 run: plan and server](prompt-log.md#multiplayer-v2-run-plan-step-1-and-server-step-2--2026-11-25--alvarofeher).

### 2026-11-27 — Boss entrance animation, second version — alvarofeher — commit (pending)
- **Type:** assets
- **What changed:** the boss entrance now uses the second generated version of the animation, which has a new,
  more muscular and menacing Crab Emperor portrait. Same timing, banner and titles; the game still freezes while it plays.
- **Modules/files touched:** `assets/animations/crab_intro_animation 3/` (new), `src/client/ui/BossIntroCutscene.js`
  (reads the new frames). The first version in `assets/animations/crab_intro_animation/` is no longer used.
- **Why:** the team preferred the new portrait.
- **Evidence:** `production/qa/evidence/2026-11-27-15-29-*_new-boss-intro-*.png`.
- **Prompt log:** [Boss entrance animation, second version](prompt-log.md#art-boss-entrance-animation-second-version--2026-11-27--alvarofeher).

### 2026-11-27 — Generated entrance animation for the Crab Emperor — alvarofeher — commit c4217a1
- **Type:** feature, assets
- **What changed:** when the final boss appears, a generated 3-second animation (portrait, banner, "CRAB EMPEROR -
  TYRANT OF THE TIDE") plays over the game. The game is frozen while it plays and the boss music keeps running.
  After the last frame it fades out (0.3 s) and play resumes. It replaces the old letterbox name card.
- **Modules/files touched:** `assets/animations/crab_intro_animation/` (new: 90 overlay frames, a preview set with
  the game baked in, and separate layers), `src/client/ui/BossIntroCutscene.js` (new),
  `src/client/scenes/GameScene.js`, `src/client/scenes/BootScene.js` (loads the frames), `src/client/gfx/boss.js`
  (old card removed), `src/shared/config.js` (`finalBoss.introCutscene`), `tests/unit/ui/bossIntro.test.js`.
- **Why:** a stronger boss entrance, made with a generated animation instead of code-drawn shapes.
- **Evidence:** `production/qa/evidence/2026-11-27-15-18-*_boss-intro-*.png` (during and after). The game time
  stayed at 3.017 s for the whole animation and moved on once it ended.
- **Prompt log:** [Boss entrance animation](prompt-log.md#art-generated-entrance-animation-for-the-crab-emperor--2026-11-27--alvarofeher).

### 2026-11-27 — Comic "HIT!" pop-up on player damage — alvarofeher — commit ea6cee5
- **Type:** feature
- **What changed:** when a player takes damage, a bold white comic-style "HIT!" pops up next to them with a
  random tilt, then floats up and fades after about half a second.
- **Modules/files touched:** `src/client/art/hitText.js` (new), `src/client/systems/EffectsSystem.js`,
  `src/client/scenes/BootScene.js`, `src/client/scenes/GameScene.js`, `src/shared/config.js`
  (`display.hitText` timings and offsets), `tests/unit/art/hitText.test.js`.
- **Why:** hits were easy to miss among the sparks and screen shake.
- **Evidence:** `production/qa/evidence/2026-11-27-14-53-3*_hit-text-*.png` (the `14-52-*` shots are the first attempt).
- **Prompt log:** [Comic "HIT!" pop-up](prompt-log.md#juice-comic-hit-pop-up-when-the-hero-is-hit--2026-11-27--alvarofeher).

### 2026-11-27 — Rename the game to Claw Survival — brandocorti — commit aa3cb0a
- **Type:** refactor
- **What changed:** the working title `[GAME TITLE]` is now **Claw Survival**: main menu title, browser tab title,
  README, how-to-play file, code guide and game brief. The GitHub repository is renamed from `GEN_AI` to
  `Claw-Survival` (clone address and folder name in the docs updated; GitHub redirects the old address). The npm
  package is now `claw-survival`. The settings key in the browser's local storage is now `claw-survival-settings`,
  so everyone's saved settings (volume, etc.) reset once.
- **Modules/files touched:** `src/client/scenes/MenuScene.js`, `src/client/settings.js`, `src/client/index.html`,
  `src/README.md`, `README.md`, `HOW_TO_PLAY.txt`, `package.json`, `package-lock.json`, `design/game-brief.md`.
- **Why:** the team chose the final name.
- **Left unchanged on purpose:** `prompts/game-prompt-v1.md` (the original prompt, kept as written) and older
  changelog entries, which still say `GEN_AI` because that was the name when they were written.
- **Prompt log:** [Naming: rename the game and the repo](prompt-log.md)

### 2026-11-27 — Rename the game and the repository to Claw Survival — brandocorti — commit e692612
- **Type:** refactor
- **What changed:** the working title `[GAME TITLE]` is now **Claw Survival** (browser tab title, README, how-to-play
  file, code guide, game brief). The GitHub repository is renamed from `GEN_AI` to `Claw-Survival`, so the game's
  address will be `brandocorti.github.io/Claw-Survival/`. The npm package is now `claw-survival`.
- **Modules/files touched:** `README.md`, `HOW_TO_PLAY.txt`, `package.json`, `package-lock.json`, `vite.config.js`
  (comment), `src/README.md`, `src/client/index.html`, `design/game-brief.md`, `docs/deployment-plan.md`.
- **Why:** the team chose the final name. Done before the first deploy so the public link never uses the old name.
- **Left unchanged on purpose:** `prompts/game-prompt-v1.md` (the original prompt, kept as written) and the older
  entries of this changelog, which still say `GEN_AI` because that was the name when they were written.
  GitHub redirects the old repository address, so old links keep working.
- **Prompt log:** [Naming: rename the game and the repo](prompt-log.md)

### 2026-11-25 — Deploy to GitHub Pages (setup) — brandocorti — commit 9e28cd0
- **Type:** feature
- **What changed:** the game can now be published as a static site. `vite.config.js` uses relative asset
  paths (`base: './'`), so the build also works from a sub-path such as `brandocorti.github.io/GEN_AI/`.
  A new GitHub Actions workflow runs `npm run smoke` (tests and build) and publishes `dist/` to GitHub
  Pages. It only triggers on pushes to `main`, so nothing is published from the `deployment` branch.
- **Modules/files touched:** `vite.config.js`, `.github/workflows/deploy.yml`, `docs/deployment-plan.md`
  (followed, not changed).
- **Why:** the team needs a public link for the demo and the Moodle PDF (Phase A of the deployment plan).
- **Evidence:** `npm run smoke` passes locally (134 tests, build OK) and `dist/index.html` loads its script
  from `./assets/...`. Not yet verified online: the first real deploy needs Pages enabled by the repo owner.
- **Prompt log:** [Deployment: set up GitHub Pages from the plan](prompt-log.md)

### 2026-11-25 — Graphics upgrade M3: the hero — Esteban — commit 80e5856
- **Type:** feature, assets
- **What changed:** redrawn hero (18×23, teal vest) with 4-frame walks, idle, blink, hurt face, tuck roll and
  slingshot pull; white flash on a hit and a light flicker while invulnerable. Four example skins. The salesman
  matches the new size.
- **Modules/files touched:** `src/shared/art/hero.js`, `src/client/gfx/hero.js`, `src/client/entities/PlayerView.js`, `src/client/art/sprites.js`.
- **Why:** H1 to H5 of the graphics prompt.
- **Evidence:** `production/qa/evidence/*_gfx-m3-hero-sheet.png`.
- **Prompt log:** [Graphics upgrade, M1 to M4](prompt-log.md#art-graphics-upgrade-m1-to-m4--2026-11-25--esteban).

### 2026-11-25 — Graphics upgrade M2: the Crab Emperor — Esteban — commit 80e5856
- **Type:** feature, assets
- **What changed:** the final boss is an animated rig whose eyes follow you, with a warning on the ground for
  each attack (cone, lane, circle and curved arms for the spiral), an entrance card, cracks below half health,
  a death sequence that leaves its crown, and a framed health bar. Its radius grew from 15 to 22 to match the
  art, and the victory screen waits for the death sequence. No aim brackets on bosses.
- **Modules/files touched:** `src/shared/art/emperor.js`, `src/client/gfx/boss.js`, `src/client/ui/Hud.js`,
  `src/client/entities/EnemyViews.js`, `src/shared/config.js`, `src/shared/sim/systems/`.
- **Why:** V1 to V5 of the graphics prompt.
- **Evidence:** `production/qa/evidence/*_gfx-m2-*.png`. Bots starting at round 5: 25 of 34 beat it with either radius.
- **Prompt log:** [Graphics upgrade, M1 to M4](prompt-log.md#art-graphics-upgrade-m1-to-m4--2026-11-25--esteban).

### 2026-11-25 — Graphics upgrade M1: environment — Esteban — commit 80e5856
- **Type:** feature, assets
- **What changed:** painted ground with rounded, animated shores and tall cliffs; palms, shipwreck, crates and
  barrels; warm light, vignette, glows and cloud shadows; squash, debris that stays, scorch marks, footprints and
  hit-stop; framed HUD with level pips and a ring under the player. The wreck, crates, barrels and palm trunks
  block walking (not shots, spirits or bosses). The salesman moved next to the wreck. Bullets are drawn above props.
- **Modules/files touched:** `src/client/gfx/`, `src/shared/sim/props.js`, `src/shared/sim/map.js`,
  `src/shared/sim/flowField.js`, views, HUD.
- **Why:** E1 to E5 of the graphics prompt.
- **Evidence:** 195 unit tests pass. 60 FPS with 154 enemies and 782 enemy bullets (one player, weapon damage 0
  and invulnerable so nothing died). Bots, 60 full matches: 24 wins, 18 before. Before/after:
  `production/qa/evidence/*_gfx-before-f900.png`, `*_gfx-after-f900.png`. Not yet played by a person.
- **Prompt log:** [Graphics upgrade, M1 to M4](prompt-log.md#art-graphics-upgrade-m1-to-m4--2026-11-25--esteban).

### 2026-11-25 — Graphics upgrade M0: set-up — Esteban — commit 80e5856
- **Type:** refactor
- **What changed:** nothing visible. Graphics flags (all on; `?classic` turns them off), shared noise helpers,
  and dev capture options `?capture`, `?script` and `?bosshp=N`. The prompt and its references are in
  `improved_graphics/` (without the 30 MB of videos).
- **Modules/files touched:** `src/client/gfx/`, `src/client/main.js`, `src/client/scenes/`, `src/shared/sim/hash.js`.
- **Why:** first milestone of the graphics prompt. Status: [`graphics-upgrade.md`](graphics-upgrade.md).
- **Evidence:** two captures of the same frame are identical pixel for pixel.
- **Prompt log:** [Graphics upgrade, M0](prompt-log.md#art-graphics-upgrade-m0--2026-11-25--esteban).

### 2026-11-25 — Salesman, money, hearts, start menu and music — Esteban — commit 3b93e08
- **Type:** feature, assets
- **What changed:** enemies sometimes drop coins and, rarely, hearts. A salesman, marked by a coin over
  his head and a gold dot on the new minimap, is talked to with E: he shows every player's status and
  sells one random ability per round (10 coins, 5 more each time). He leaves when the waves end. New
  start menu, settings (volume, sound, shake, map, FPS, full screen; remembered), pause menu (Esc) and
  music: Island Pixel Waves (menu, pause, salesman, victory), Under the Canopy (rounds) and Claws of the
  Mangrove (final boss). Drops over water now land on reachable ground.
- **Modules/files touched:** `src/shared/sim/systems/` (pickups, shop, damage, xp, cards), `src/shared/sim/map.js`,
  `src/client/` (menu scene, pause, settings, shop panel, minimap, music), `assets/audio/`.
- **Why:** requested by the author, with three songs.
- **Evidence:** 168 unit tests pass; menus, shop, pause and music checked in the browser; screenshots
  `production/qa/evidence/2026-11-25-17-*`. Balance, 60 bot matches per setting: a first guess (12% coins,
  1.2% hearts) took wins from 7 to 34 of 40, so rates were cut to 4.5% and 0.2%, and spawn growth raised
  from 0.3 to 0.36 per round. Bots reaching round 4: 36 before, 35 after; winning: 13 before, 18 after.
  Complete runs average 41 coins, 2 hearts and 2 purchases. Not yet judged by a person.
- **Known limits:** with no multiplayer yet (milestone 5), the status list only shows you.
- **Prompt log:** [Salesman, money and menu](prompt-log.md#gameplay-salesman-money-hearts-menu-and-music--2026-11-25--esteban).

### 2026-11-25 — Phase 2+3: 5 timed pickup buffs, Shell shield & Bomb cannon cards, and Volcano eruptions — Team — commit e8ae537
- **Type:** feature
- **What changed:** added 5 timed pickup buffs (`totalShield` invulnerability, `multiDirFire` 4-way firing, `lifesteal` hit/kill threshold healing, `thorns` contact/boss/ranged counter-damage, and `homing` projectile steering) plus an instant Heart pickup (`heal`, +1 full heart) and `+1` half-heart heal on every XP level-up (`healOnLevelUp`); implemented 2 new card abilities (`orbitShield` rotating shell barrier blocking bullets at L1-L2 and reflecting them with `+1.0s` lifetime at L3-L4, `bombCannon` lobbed ballistic explosives bypassing rocks and triggering coconut chain reactions); added environmental `hazards.js` system simulating timed volcano warning rings, falling rocks, and crater impacts; integrated minimal placeholder pixel art, right-edge HUD effect labels, and typed SimEvents (`totalShieldBlocked`, `shieldBlocked`, `shieldReflected`, `thornsHit`, `lifestealHeal`, `bombLaunched`, `volcanoStarted`, `volcanoRockImpact`) with 0 changes to map/tileset files.
- **Modules/files touched:** `src/shared/content/effects/` (`totalShield.js`, `multiDirFire.js`, `lifesteal.js`, `thorns.js`, `homing.js`, `heal.js`, `index.js`), `src/shared/content/abilities/` (`orbitShield.js`, `bombCannon.js`, `index.js`), `src/shared/sim/entities/` (`bomb.js`, `player.js`, `bullet.js`), `src/shared/sim/systems/` (`hazards.js`, `abilities.js`, `combat.js`, `damage.js`, `effects.js`, `xp.js`), `src/shared/sim/world.js`, `src/shared/config.js`, `src/client/art/` (`effectArt.js`, `cardArt.js`, `sprites.js`), `src/client/entities/` (`AbilityViews.js`, `PlayerView.js`), `src/client/systems/EffectsSystem.js`, `src/client/ui/Hud.js`, `tests/unit/`.
- **Why:** delivers rich combat variety, defensive tactical options, sustain for solo/multiplayer, and dynamic island hazard events parallel-safe for graphics/tilesets, audio, and multiplayer teams.
- **Evidence:** 15/15 test files and 161/161 unit tests passing (`tests/unit/sim/effects.test.js`, `abilities.test.js`, `hazards.test.js`), plus `vite build` production bundle verified via `npm run smoke`.
- **Prompt log:** [Phase 2+3 timed buffs, cards, and volcano hazards](prompt-log.md#gameplay-phase-23-timed-buffs-shieldbomb-cards-and-volcano-hazards--2026-11-25--team).

### 2026-11-25 — Phase 1: timed status effects, buff pickups, and attacker tracking — Team — commit 9a7091a
- **Type:** feature
- **What changed:** added a pure-simulation timed `statusEffects` system (`player.effects`) with `doubleXp` (2x XP for 9s) as the first buff, periodic buff pickups on walkable sand (`world.pickups`), right-edge HUD effect timer icons (buffs in gold, debuffs in reserved purple), and `?pickup` dev shortcut. Also added attacker `source` tracking to `damagePlayer()` and damage hooks on active effects.
- **Modules/files touched:** `src/shared/content/effects/`, `src/shared/sim/systems/` (effects, pickups, abilities, damage, xp, combat, enemies), `src/shared/sim/entities/` (player, pickup), `src/shared/` (world, config, protocol), `src/client/` (effectArt, PickupViews, Hud, BootScene, GameScene, EffectsSystem, devOptions, LocalTransport), `tests/unit/`.
- **Why:** builds the shared foundation required for Phase 2 solo buffs and Milestone 6 curses/sabotage credit without coupling game rules to Phaser.
- **Prompt log:** [Phase 1 status effects and pickups](prompt-log.md#gameplay-phase-1-timed-status-effects-and-buff-pickups--2026-11-25--team).

### 2026-11-25 — Final boss duel and victory — Esteban — commit 142a7cd
- **Type:** feature
- **What changed:** when the 5 minutes run out, all enemies and their bullets vanish and, after 3 quiet
  seconds, the Crab Emperor appears alone for a one-against-one duel with the clock stopped. Beating it
  wins ("YOU SURVIVED!", R to play again). Round 5 no longer has a Crab King; round 3 still does. Both
  bosses now cross water and crush the rocks they walk over. New dev option `?boss`.
- **Modules/files touched:** `src/shared/sim/systems/` (spawner, enemies, cards), `src/shared/sim/map.js`,
  `src/shared/content/enemies/` (boss, crabKing, crabEmperor), `src/client/` (HUD, art, map, effects).
- **Why:** the author asked for a duel with the final boss after the timer, not while it runs.
- **Evidence:** 134 unit tests pass; the whole sequence was played in the browser by a scripted player
  with extra hearts, screenshots in `production/qa/evidence/2026-11-25-16-4*`. In bot matches started at
  round 5 with 15 cards, 25 of 30 reached the boss and 22 beat it, in about 34 s. Played full matches:
  13 of 48 reached it with slightly lower boss health (600 instead of 800). The author then played it: "ok perfect".
- **Prompt log:** [Final boss duel](prompt-log.md#gameplay-final-boss-duel-after-the-timer--2026-11-25--esteban).

### 2026-11-25 — Late rounds one step softer — Esteban — commit 142a7cd
- **Type:** feature (balance)
- **What changed:** spawn rate grows by +0.3/s per round (was +0.4) and enemy health by +15% per round
  (was +20%). Round 1 is unchanged.
- **Modules/files touched:** `src/shared/config.js` (numbers only), docs.
- **Why:** after asking for round 5 to try it, the author asked for "a little bit less".
- **Evidence:** bots starting at round 5 with 15 cards: 41 of 60 survived before, 49 after; enemies on
  screen 18.9 before, 15.8 after. Full matches won: 5 of 40 before, 9 after.
- **Prompt log:** [A little bit less](prompt-log.md#balance-a-little-bit-less-in-round-5--2026-11-25--esteban).

### 2026-11-25 — A bit softer: gentler late rounds — Esteban — commit 142a7cd
- **Type:** feature (balance)
- **What changed:** the match stays at 5 minutes and round 1 stays busy, but difficulty climbs more
  slowly: spawn rate 1.6/s in round 1 (was 1.8) and +0.4/s per round (was +0.8), enemy health +20% per
  round (was +30%), and fewer skeletons and tikis in rounds 2 to 5.
- **Modules/files touched:** `src/shared/config.js` (numbers only), docs.
- **Why:** after playing the previous version, the author could not get past round 4.
- **Evidence:** 40 bot matches per setting. Bots reaching round 4: 4 before, 21 after. Winning: 0 before,
  5 after. Enemies on screen in round 1: 8.1 before, 6.9 after (1.7 in the original 10-minute version).
- **Prompt log:** [A bit softer](prompt-log.md#balance-a-bit-softer-round-4-was-a-wall--2026-11-25--esteban).

### 2026-11-25 — Shorter and harder: 5-minute match, more enemies — Esteban — commit 142a7cd
- **Type:** feature (balance)
- **What changed:** a match lasts 5 minutes instead of 10 (five 1-minute rounds). Enemies spawn three
  times as fast in round 1, skeletons appear from round 1 and tikis from round 2, and the Crab King
  arrives with 25 s left in rounds 3 and 5.
- **Modules/files touched:** `src/shared/config.js` (numbers only), a config sanity test, docs.
- **Why:** feedback after playing: the timer was too long, there were too few creatures and it was
  very easy.
- **Evidence:** bots played whole matches without graphics. Average enemies on screen per round
  (careful bot): before 1.7 / 3.8 / 8.4 / 9.4 / 9.5, after 8.4 / 14.1 / 14.9 / 16.9 / 20.8. Later
  rounds only count the bots still alive. Careful bots won 6 of 24 matches before and 1 of 10 after.
  Bots dodge worse than people, so these numbers compare settings; they do not predict a player.
- **Prompt log:** [Shorter and harder](prompt-log.md#balance-shorter-and-harder-after-playing--2026-11-25--esteban).

### 2026-11-25 — Milestone 3: level-up cards and 8 abilities — Esteban — commit cddb0f3
- **Type:** feature
- **What changed:** leveling up pauses the game and offers 3 random cards; pick with the mouse or
  1 / 2 / 3. Abilities: damage, fire rate, move speed, max hearts, multishot, piercing, orbiting
  coconuts, fire-trail roll. Picking one again makes it stronger, up to a maximum. Owned abilities
  show at the left of the HUD. New dev option `?cards=N`.
- **Modules/files touched:** `src/shared/content/abilities/`, `src/shared/sim/systems/` (abilities,
  cards, combat, movement), `src/client/ui/CardScreen.js`, `src/client/entities/AbilityViews.js`,
  `src/client/art/cardArt.js`, `tests/unit/`.
- **Why:** milestone 3 of the plan in `design/game-brief.md`.
- **Evidence:** 114 unit tests pass; cards picked by real clicks and keys in the browser, also after a
  resize; a fully maxed build ran at 60 FPS with up to 15 enemies. Screenshots:
  `production/qa/evidence/2026-11-25-*`. Balance has only been tried with a scripted player.
- **Prompt log:** [Level-up cards](prompt-log.md#gameplay-level-up-cards-ask-for-a-recap-then-approve--2026-11-25--esteban).

### 2026-11-25 — Corrections to earlier entries — Esteban — commit 9d4100e
- **Type:** docs
- **What changed:** three statements in the entries below are wrong. Old entries are never rewritten,
  so they are corrected here:
  - Milestone 2 says the control change "came from playtesting milestone 1". Nobody stated that.
  - Milestone 2's "155 enemies + 505 bullets at 60 FPS" was measured with one player, weapon damage
    set to 0 and the player made invulnerable, so that nothing died. It is not the 6-player target.
  - The framework entry says its hooks block commits of `.env` files. They do not: `.gitignore` keeps
    `.env` out of commits, and the framework's settings block reading and editing `.env` files.
- **Why:** the AI wrote them without a source.
- **Prompt log:** "Model limitations" in [prompt-log.md](prompt-log.md).

### 2026-11-19 — Milestone 2: enemies, rounds, XP, HUD, auto-aim — Esteban — commit 57e1af1
- **Type:** feature
- **What changed:** the game is now playable solo PvE. Survive a 10-minute match of 5 rounds
  against crabs (sideways charges), coconuts (explode on death and set off chain reactions),
  skeleton pirates (aimed shots), tiki spirits (rotating bullet rings) and the Crab King
  mini-boss (rounds 3 and 5). Enemies drop XP gems; you level up. The HUD has hearts, XP bar,
  round, timer, kills and a boss bar, plus a game-over screen (R to retry). The slingshot now
  fires automatically (WASD + Space only).
- **Modules/files touched:** `src/shared/sim/systems/` (combat, damage, enemies, spawner, xp),
  `src/shared/sim/flowField.js`, `src/shared/content/enemies/`, `src/shared/content/arenas/beach.js`,
  `src/client/` (enemy art, views, HUD, effects), `tests/unit/`.
- **Why:** milestone 2 of the plan in `design/game-brief.md`. The control change came from
  playtesting milestone 1.
- **Evidence:** 78 unit tests pass; 155 enemies + 505 bullets at 60 FPS (simulation 0.78 ms per
  frame); screenshots in `production/qa/evidence/2026-11-19-*`.
- **Prompt log:** [Survivors-style controls](prompt-log.md#gameplay-survivors-style-controls-auto-fire-instead-of-mouse-aiming--2026-11-18--esteban).

### 2026-11-18 — Milestone 1: project setup and test arena — Esteban — commit 57e1af1
- **Type:** feature
- **What changed:** first runnable version. A pixel-perfect 480×270 canvas (whole-number
  scaling, sharp pixels on any screen), a beach arena with cliffs, rocks and water, and a
  castaway who walks, aims, shoots a slingshot and dodge-rolls. All art is placeholder pixel
  art drawn in code.
- **Modules/files touched:** `package.json`, `vite.config.js`, `src/shared/` (config, simulation,
  map), `src/client/` (Phaser scenes, art, input, camera), `tests/unit/`.
- **Why:** milestone 1 of the plan. The rules live in `src/shared` (no Phaser) so the
  multiplayer server in milestone 5 can run the same code.
- **Note:** milestones 1 and 2 were pushed to GitHub together in one commit, so they share a hash.
- **Prompt log:** [Initial game spec](prompt-log.md#whole-game-initial-game-spec-and-build-plan--2026-11-18--esteban),
  [Write code to files](prompt-log.md#workflow-write-code-to-files-not-to-the-chat--2026-11-18--esteban).

### 2026-11-18 — Add the Claude Code Game Studios framework — Esteban — commit 1507d10
- **Type:** docs / tooling
- **What changed:** added the open-source framework our Claude Code sessions use (`.claude/`
  agents, skills, hooks, rules). The team's `CLAUDE.md` text is unchanged; the framework's
  settings are appended as its section 10.
- **Modules/files touched:** `.claude/`, `CLAUDE.md`, `licenses/`, framework docs.
- **Why:** gives the AI agent a structured workflow (plans, tests, evidence screenshots) and
  safety hooks (for example it blocks `rm -rf` and commits of `.env` files).
- **Prompt log:** —
