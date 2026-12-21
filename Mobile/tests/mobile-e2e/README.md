# Mobile browser checks (Playwright)

Checks of the phone version in real browser engines, in phone mode (touch, small landscape
screens, iPhone-style late size readings when rotating). They complement the unit tests
(`npm run smoke`) and are **not** part of CI: run them by hand after a mobile change.

## Setup (once)

```sh
pip install playwright pillow
python3 -m playwright install chromium
```

## Run

```sh
npm run dev          # game on http://localhost:5174 (dev mode: the checks need its debug hooks)
npm run server       # game server, for the online checks (rooms, reconnect, wording "online")
tests/mobile-e2e/run_all.sh http://localhost:5174 http://localhost:5174
```

Results go to `tests/mobile-e2e/out/` (ignored by git): one `.txt` per check, screenshots,
and `summary.txt`. One check alone: `python3 tests/mobile-e2e/run_suite.py tests/mobile-e2e/wording_e2e.py http://localhost:5174 /tmp/out phone`.

| Check | What it proves |
|---|---|
| `wording_e2e.py` | phones see no key/mouse words; every mentioned button works by tap (menu, cards, target picker, pause, salesman tap, shop, end screen, spectator); desktop unchanged. Modes: `phone`, `small`, `desktop`, `online`, `all` |
| `rotate_full.py`, `rotate_repro2.py`, `rotate_pause.py`, `ios_late.js` | no blank screen after rotating (3 phones, menu/solo/online, window/full screen); the run pauses while upright and a tap on Resume continues |
| `ctxloss2.py` | graphics lost and restored / never restored: notice and TAP TO RELOAD |
| `touch_e2e.py` | drag to walk, swipe to roll, two fingers, PAUSE button, desktop keys |
| `roll_button_e2e.py` | round ROLL button: one tap one roll, cooldown ring, hidden when it must be |
| `rooms_e2e.py`, `reconnect_e2e.py` | two phones in an online room; dropped connections come back (30 s grace) |
| `solo_deep.py`, `shots.py`, `crabking.py` | a long solo run, desktop screenshots, the boss entrance |
| `prod_check_slow.py` | the public site on a slow line: loading screen, menu, a run |

`run_suite.py` wraps every check: it waits for the game's loading screen to go instead of for
the network to go quiet (the game keeps downloading the boss frames in the background).

Missing from this folder: the earlier end-screen-buttons and online-with-bots scripts were lost
before they were saved here. `wording_e2e.py` covers the end-screen buttons, and `rooms_e2e.py` covers online play.
