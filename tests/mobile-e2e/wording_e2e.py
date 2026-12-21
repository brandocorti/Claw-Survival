"""Mobile wording check. Phone (touch, 844x390 landscape) and desktop: open every screen, read ALL
visible text, fail if a phone sees a key or mouse word, tap every button the text mentions.
Usage: wording_e2e.py <dev-server-url> <out-dir> [phone|desktop|online|all]"""
import re, sys, time
from playwright.sync_api import sync_playwright

URL, OUT = sys.argv[1].rstrip("/"), sys.argv[2]
ONLY = sys.argv[3] if len(sys.argv) > 3 else "all"
results, table = [], []
KEY_WORDS = re.compile(r"\bWASD\b|\bSPACE\b|\bESC\b|CLICK|MOUSE|\bPRESS\b|ARROWS|\[[A-Z0-9]+\]|^E\b|\bE TALK\b|\b1 2 3\b|\b1-\d")

def check(name, ok, detail=""):
    results.append(bool(ok)); print(("PASS " if ok else "FAIL ") + name + (f"  ({detail})" if detail else ""), flush=True)

def wait_for(page, js, timeout=20):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if page.evaluate(js): return True
        except Exception: pass
        time.sleep(0.2)
    return False

# Every visible pixel-font text in a scene, with its place on the 480x270 picture; plus visible HTML labels.
TEXTS = """(key) => { const sc = window.__game.scene.getScene(key); const cam = sc.cameras.main; const out = [];
  const walk = (list, vis0) => { for (const o of list) { const vis = vis0 && o.visible !== false && (o.alpha ?? 1) > 0.05;
    if (o.list) walk(o.list, vis);
    if (o.type === 'BitmapText' && vis && o.text.trim()) { const b = o.getBounds(); const sf = o.scrollFactorX;
      const x = (b.centerX - cam.scrollX * sf - cam.width / 2) * cam.zoom + cam.width / 2, y = (b.centerY - cam.scrollY * sf - cam.height / 2) * cam.zoom + cam.height / 2;
      if (x > -10 && x < 490 && y > -10 && y < 280) out.push({ text: o.text, x, y }); } } };
  walk(sc.children.list, true);
  for (const el of document.querySelectorAll('#touch-layer button:not(.hidden), #rotate-overlay.show, #reconnect-overlay.show'))
    if (el.offsetParent !== null && el.textContent.trim()) out.push({ text: el.textContent.trim().toUpperCase(), x: -1, y: -1, html: true });
  return out; }"""

def texts(pg, key="Game"): return pg.evaluate(TEXTS, key)

def find(pg, needle, key="Game"):
    for t in texts(pg, key):
        if needle in t["text"] and not t.get("html"): return t
    return None

def tap_game(pg, x, y, touch=True):
    b = pg.locator("#game canvas").bounding_box()
    px, py = b["x"] + x * b["width"] / 480, b["y"] + y * b["height"] / 270
    if touch: pg.touchscreen.tap(px, py)
    else: pg.mouse.click(px, py)

def tap_text(pg, needle, key="Game", touch=True):
    t = find(pg, needle, key)
    if t: tap_game(pg, t["x"], t["y"], touch); time.sleep(0.45)
    return t is not None

def screen(pg, name, key="Game", phone=True, expect=()):
    ts = texts(pg, key); joined = " | ".join(t["text"] for t in ts)
    pg.screenshot(path=f"{OUT}/{'phone' if phone else 'desktop'}_{name}.png")
    if phone:
        bad = [t["text"] for t in ts if KEY_WORDS.search(t["text"])]
        check(f"phone {name}: no key or mouse words on screen", not bad, f"bad={bad}")
    missing = [e for e in expect if e not in joined]
    check(f"{'phone' if phone else 'desktop'} {name}: shows {list(expect)}", not missing, f"missing={missing}; seen: {joined[:300]}")
    return ts

ME = "() => window.__scene.transport.getLocalPlayer()"

def kill(pg):
    pg.evaluate("() => { const p = window.__scene.transport.world.players[0]; p.health = 0; p.alive = false; }")
    return wait_for(pg, "() => window.__scene.runIsOver()", 10)

def solo_run(br, phone, size=(844, 390)):
    if phone: ctx = br.new_context(viewport={"width": size[0], "height": size[1]}, device_scale_factor=3, is_mobile=True, has_touch=True)
    else: ctx = br.new_context(viewport={"width": 1280, "height": 720})
    pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    tag = "phone" if phone else "desktop"

    # --- Start menu, How to play ---
    pg.goto(URL + "/", wait_until="domcontentloaded", timeout=120000)
    wait_for(pg, "() => window.__menu && !document.getElementById('boot-loading') && window.__game.scene.isActive('Menu')", 60); time.sleep(1)
    check(f"{tag} menu: is touch device = {phone}", pg.evaluate("() => matchMedia('(pointer: coarse)').matches") == phone)
    ok = tap_text(pg, "HOW TO PLAY", "Menu", phone)
    if phone:
        screen(pg, "menu_help", "Menu", True, ["DRAG ANYWHERE", "ROLL BUTTON", "TAP THE SALESMAN", "TAP A CARD", "PAUSE BUTTON", "SLINGSHOT FIRES BY ITSELF"])
        table.append(("Menu, How to play", "WASD OR ARROWS MOVE / SPACE DODGE ROLL / E TALK TO THE SALESMAN / MOUSE OR 1 2 3 PICK A CARD / ESC PAUSE",
                      "DRAG ANYWHERE MOVE / ROLL BUTTON DODGE ROLL / TAP THE SALESMAN SHOP / TAP A CARD PICK A CARD / PAUSE BUTTON PAUSE", "BACK tap: see below"))
    else:
        screen(pg, "menu_help", "Menu", False, ["WASD OR ARROWS   MOVE", "SPACE            DODGE ROLL", "MOUSE OR 1 2 3", "ESC              PAUSE"])
    tap_text(pg, "BACK", "Menu", phone)
    check(f"{tag} menu: tapping How to play then Back works", ok and find(pg, "START RUN", "Menu") is not None)

    # --- A run with 2 level-ups waiting: HUD hint and cards ---
    pg.goto(URL + "/?cards=2&tough", wait_until="domcontentloaded", timeout=120000)
    wait_for(pg, "() => window.__scene?.transport?.getLocalPlayer?.() && !!window.__scene.cardScreen.shown", 60); time.sleep(0.6)
    hint = "DRAG TO MOVE   ROLL BUTTON TO DODGE" if phone else "WASD MOVE   SPACE ROLL   E TALK   ESC PAUSE"
    check(f"{tag} HUD hint reads '{hint}'", pg.evaluate("() => window.__scene.hud.hint.text") == hint)
    title = "CHOOSE A CARD - TAP IT" if phone else "CHOOSE A CARD - CLICK IT OR PRESS ITS NUMBER"
    ts = screen(pg, "cards", "Game", phone, [title] + ([] if phone else ["[1]", "[2]", "[3]"]))
    if phone:
        table.append(("HUD hint", "DRAG TO MOVE   TAP ROLL OR SWIPE >", hint, "ROLL button: covered by roll_button_e2e"))
    before = pg.evaluate("() => JSON.stringify(window.__scene.transport.getLocalPlayer().abilities)")
    shown0 = pg.evaluate("() => window.__scene.cardScreen.shown.join()")
    names = [t for t in ts if 100 < t["y"] < 160 and 0 < t["x"] < 480 and t["y"] > 130]  # card names (TOP+58)
    if phone:
        tap_game(pg, 240 - 130, 150, True)  # middle of the first card
    else:
        pg.keyboard.press("1")
    time.sleep(0.7)
    after = pg.evaluate("() => JSON.stringify(window.__scene.transport.getLocalPlayer().abilities)")
    check(f"{tag} cards: {'tapping' if phone else 'key 1 on'} the first card picks it", after != before, f"{before} -> {after}")
    if phone: table.append(("Level-up cards", "CHOOSE A CARD - CLICK IT OR PRESS ITS NUMBER, [1] [2] [3] under cards", title + " (no numbers)", "yes"))

    # --- Curse target picker (needs rivals: opened directly with two fake rivals) ---
    wait_for(pg, "() => !!window.__scene.cardScreen.shown", 5)
    pg.evaluate("() => window.__scene.cardScreen.openTargetPicker(0, 'fogOfWar', [{ id: 'r1', name: 'Ana', level: 3, alive: true }, { id: 'r2', name: 'Bea', level: 2, alive: true }])")
    time.sleep(0.4)
    ttl = "CHOOSE A TARGET - TAP A NAME" if phone else "CHOOSE A TARGET - CLICK OR PRESS 1-2"
    screen(pg, "target", "Game", phone, [ttl, "BACK", "ANA (LV 3)"] + ([] if phone else ["[ESC] BACK", "[1] ANA"]))
    if phone:
        tap_text(pg, "BACK", "Game", True)
    else:
        pg.keyboard.press("Escape"); time.sleep(0.4)
    back = pg.evaluate("() => ({ targeting: window.__scene.cardScreen.isTargeting, cards: !!window.__scene.cardScreen.shown, pause: window.__scene.pauseMenu.isOpen })")
    check(f"{tag} target picker: {'tapping BACK' if phone else 'Esc'} goes back to the cards", not back["targeting"] and back["cards"] and not back["pause"], str(back))
    if phone:
        # Also a tap on a name picks it (the pick is a request; solo has no rivals, so only check the request).
        pg.evaluate("() => window.__scene.cardScreen.openTargetPicker(0, 'fogOfWar', [{ id: 'r1', name: 'Ana', level: 3, alive: true }])"); time.sleep(0.4)
        pg.evaluate("() => { const cs = window.__scene.cardScreen; const orig = cs.takePick.bind(cs); window.__picks = []; cs.takePick = () => { const p = orig(); if (p) window.__picks.push(p); return p; }; }")
        tap_text(pg, "ANA (LV 3)", "Game", True); time.sleep(0.3)
        picks = pg.evaluate("() => window.__picks")
        check("phone target picker: tapping a name chooses that rival", any(p.get("targetId") == "r1" for p in picks), str(picks))
        table.append(("Curse target picker", "CHOOSE A TARGET - CLICK OR PRESS 1-N, [1] NAME, [ESC] BACK", ttl + ", NAME (LV n), BACK", "yes (name and BACK)"))
    if wait_for(pg, "() => !!window.__scene.cardScreen.shown", 3):
        if phone: tap_game(pg, 240 - 130, 150, True)
        else: pg.keyboard.press("1")
    check(f"{tag} cards all picked, game running", wait_for(pg, "() => !window.__scene.cardScreen.shown", 6))

    # --- Pause ---
    if phone:
        pg.locator("#touch-layer .touch-pause").tap(); time.sleep(0.5)
    else:
        pg.keyboard.press("Escape"); time.sleep(0.5)
    check(f"{tag} pause: {'PAUSE button' if phone else 'Esc'} opens the pause menu", pg.evaluate("() => window.__scene.pauseMenu.isOpen"))
    screen(pg, "pause", "Game", phone, ["PAUSED"])
    if phone:
        ok = tap_text(pg, "RESUME", "Game", True)
        check("phone pause: tapping RESUME closes it", ok and not pg.evaluate("() => window.__scene.pauseMenu.isOpen"))
        table.append(("Pause menu", "(no key words)", "unchanged; opened with the PAUSE button", "yes (PAUSE, RESUME)"))
    else:
        pg.keyboard.press("Escape"); time.sleep(0.4)
        check("desktop pause: Esc closes it", not pg.evaluate("() => window.__scene.pauseMenu.isOpen"))

    # --- The salesman ---
    if phone:
        # A tap on the ground away from him does not open the shop.
        pg.evaluate("() => { const w = window.__scene.transport.world; const v = w.map.vendor; const p = w.players[0]; p.x = v.x; p.y = v.y + 22; p.coins = 999; }")
        time.sleep(0.6)
        vs = pg.evaluate("""() => { const sc = window.__scene; const cam = sc.cameras.main; const v = sc.vendorView;
          const f = (x, y) => ({ x: (x - cam.scrollX - cam.width / 2) * cam.zoom + cam.width / 2, y: (y - cam.scrollY - cam.height / 2) * cam.zoom + cam.height / 2 });
          return { body: f(v.at.x, v.at.y - 8), away: f(v.at.x + 70, v.at.y - 8), prompt: v.prompt.visible, promptText: v.prompt.text, zoom: cam.zoom }; }""")
        check("phone salesman: 'TAP ME' shows over him when close", vs["prompt"] and vs["promptText"] == "TAP ME", str(vs))
        tap_game(pg, vs["away"]["x"], vs["away"]["y"], True); time.sleep(0.5)
        check("phone salesman: a tap on the ground next to him does NOT open the shop", not pg.evaluate("() => window.__scene.shopPanel.isOpen"))
        pg.evaluate("() => { const w = window.__scene.transport.world; const v = w.map.vendor; const p = w.players[0]; p.x = v.x; p.y = v.y + 22; }"); time.sleep(0.3)
        tap_game(pg, vs["body"]["x"], vs["body"]["y"], True); time.sleep(0.6)
        check("phone salesman: tapping him opens the shop", pg.evaluate("() => window.__scene.shopPanel.isOpen"))
    else:
        pg.evaluate("() => { const w = window.__scene.transport.world; const v = w.map.vendor; const p = w.players[0]; p.x = v.x; p.y = v.y + 22; p.coins = 999; }")
        time.sleep(0.6)
        check("desktop salesman: 'E TALK' shows over him", pg.evaluate("() => window.__scene.vendorView.prompt.visible && window.__scene.vendorView.prompt.text === 'E TALK'"))
        pg.keyboard.press("e"); time.sleep(0.6)
        check("desktop salesman: E opens the shop", pg.evaluate("() => window.__scene.shopPanel.isOpen"))
    screen(pg, "shop", "Game", phone, ["LEAVE", "BUY FOR"] + ([] if phone else ["[E] LEAVE", "[1] BUY FOR"]))
    coins0 = pg.evaluate("() => window.__scene.transport.getLocalPlayer().coins")
    if phone: tap_text(pg, "BUY FOR", "Game", True)
    else: pg.keyboard.press("1"); time.sleep(0.5)
    roll = pg.evaluate("() => { const p = window.__scene.transport.getLocalPlayer(); return { coins: p.coins, roll: p.lastRoll }; }")
    check(f"{tag} shop: {'tapping BUY' if phone else 'key 1'} buys", roll["coins"] < coins0 and roll["roll"], f"{coins0} -> {roll}")
    if phone: tap_text(pg, "LEAVE", "Game", True)
    else: tap_text(pg, "[E] LEAVE", "Game", False)
    check(f"{tag} shop: {'tapping' if phone else 'clicking'} LEAVE closes it", not pg.evaluate("() => window.__scene.shopPanel.isOpen"))
    if phone:
        # Dragging across him walks; it never opens the shop.
        pg.evaluate("() => { const w = window.__scene.transport.world; const v = w.map.vendor; const p = w.players[0]; p.x = v.x; p.y = v.y + 22; }"); time.sleep(0.3)
        b = pg.locator("#game canvas").bounding_box()
        cx, cy = b["x"] + vs["body"]["x"] * b["width"] / 480, b["y"] + vs["body"]["y"] * b["height"] / 270
        cdp = pg.context.new_cdp_session(pg)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": cx, "y": cy, "id": 5}]})
        for i in range(1, 10):
            cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": cx + i * 9, "y": cy + i * 3, "id": 5}]}); time.sleep(0.05)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        time.sleep(0.5)
        check("phone salesman: a drag across him does NOT open the shop", not pg.evaluate("() => window.__scene.shopPanel.isOpen"))
        table.append(("Salesman", "E TALK over his head (shop could not be opened on a phone at all)", "TAP ME; tap him to open", "yes (ground tap and drag do not open)"))
        table.append(("Shop", "[1] BUY FOR N / [E] LEAVE", "BUY FOR N / LEAVE", "yes (buy and leave)"))

    # --- End screen: PLAY AGAIN, then MENU ---
    check(f"{tag} end screen reached", kill(pg)); time.sleep(1.2)
    screen(pg, "end", "Game", phone, ["PLAY AGAIN", "MENU"] + ([] if phone else ["[R] PLAY AGAIN", "[M] MENU"]))
    if phone: tap_text(pg, "PLAY AGAIN", "Game", True)
    else: tap_text(pg, "PLAY AGAIN", "Game", False)
    again = wait_for(pg, "() => window.__scene?.transport?.getLocalPlayer?.()?.alive && !window.__scene.runIsOver() && window.__scene.transport.world.match.elapsed < 3", 10)
    check(f"{tag} end screen: {'tapping' if phone else 'clicking'} PLAY AGAIN starts a new run", again)
    time.sleep(0.8); kill(pg); time.sleep(1.2)
    tap_text(pg, "MENU", "Game", phone)
    check(f"{tag} end screen: {'tapping' if phone else 'clicking'} MENU opens the start menu", wait_for(pg, "() => window.__game.scene.isActive('Menu')", 10))
    if phone: table.append(("End screen", "(buttons already without keys on phones)", "PLAY AGAIN / MENU", "yes (both)"))
    check(f"{tag} no page errors", not errs, str(errs[:2]))
    ctx.close()

def online_spectate(br):
    def phone_pg(w=844, h=390, dpr=3):
        ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); pg.errs = []; pg.on("pageerror", lambda e: pg.errs.append(str(e)[:200])); return ctx, pg
    actx, A = phone_pg(); bctx, B = phone_pg(915, 412, 2.625)
    A.goto(URL + "/?online", wait_until="domcontentloaded", timeout=120000); B.goto(URL + "/?online", wait_until="domcontentloaded", timeout=120000)
    wait_for(A, "() => !!document.querySelector('#lobby-name')", 60); wait_for(B, "() => !!document.querySelector('#lobby-name')", 60)
    A.fill("#lobby-name", "ANA"); A.click("#lobby button[data-act=create]")
    wait_for(A, "() => !!document.querySelector('#lobby .code')?.textContent.trim()")
    code = A.evaluate("() => document.querySelector('#lobby .code').textContent.trim()")
    lobby_bad = [w for w in KEY_WORDS.findall(A.evaluate("() => document.getElementById('lobby').innerText.toUpperCase()"))]
    check("phone lobby: no key or mouse words", not lobby_bad, str(lobby_bad))
    B.fill("#lobby-name", "BEA"); B.fill("#lobby-code", code); B.click("#lobby button[data-act=join]")
    wait_for(A, "() => document.querySelectorAll('#lobby li').length === 2")
    A.click("#lobby button[data-act=start]")
    for x in (A, B):
        wait_for(x, "() => window.__scene?.online === true && !!window.__scene.transport.getLocalPlayer?.()", 30)
        x.evaluate("""() => { const t = () => { const sc = window.__scene; const cs = sc?.cardScreen;
          if (cs?.shown && !sc.__p) { sc.__p = 1; setTimeout(() => { if (cs.shown) { cs.choose(0); setTimeout(() => cs.isTargeting && cs.choose(0), 300); } sc.__p = 0; }, 450); }
          requestAnimationFrame(t); }; requestAnimationFrame(t); }""")
    # B walks in circles; A stands still until the crabs get it.
    end = time.time() + 260; watcher = None
    while time.time() < end and not watcher:
        B.evaluate("""() => { const f = (t, x, y) => window.dispatchEvent(new PointerEvent(t, { pointerId: 43, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
          if (!window.__kite) { window.__kite = { a: 0 }; f('pointerdown', 300, 200); } const k = window.__kite; k.a += 0.35; f('pointermove', 300 + 40 * Math.cos(k.a), 200 + 40 * Math.sin(k.a)); }""")
        try:
            A.evaluate("""() => { const sc = window.__scene; const p = sc.transport.getLocalPlayer(); const es = sc.transport.world?.enemies || [];
              const f = (t, x, y) => window.dispatchEvent(new PointerEvent(t, { pointerId: 44, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
              if (!p || !p.alive || !es.length) return; let best = null, d = 1e9;
              for (const e of es) { const dd = Math.hypot(e.x - p.x, e.y - p.y); if (dd < d) { d = dd; best = e; } }
              const a = Math.atan2(best.y - p.y, best.x - p.x);
              if (!window.__seek) { window.__seek = 1; f('pointerdown', 420, 200); } f('pointermove', 420 + 60 * Math.cos(a), 200 + 60 * Math.sin(a)); }""")
        except Exception: pass
        for x in (A, B):
            try:
                if x.evaluate("() => window.__scene.transport.spectating === true || window.__scene.transport.arenaId === 'gulag'"): watcher = x
            except Exception: pass
        time.sleep(0.25)
    check("online: one phone is out (gulag or spectating)", watcher is not None)
    if watcher:
        time.sleep(1.5)
        where = watcher.evaluate("() => window.__scene.transport.arenaId === 'gulag' ? 'gulag' : 'spectator'")
        screen(watcher, where, "Game", True, ["MENU"] if where == "spectator" else [])
        if where == "gulag":
            watcher.locator("#touch-layer .touch-pause").tap(); time.sleep(0.6)
            screen(watcher, "gulag_menu", "Game", True, ["LEAVE THE MATCH"])
            tap_text(watcher, "LEAVE THE MATCH", "Game", True)
        else:
            tap_text(watcher, "MENU", "Game", True)
        table.append(("Knocked out online (" + where + ")", "(no key words on phones)", "unchanged", "yes (" + ("PAUSE, LEAVE THE MATCH" if where == "gulag" else "MENU") + ")"))
        check("online out: leaving by tap opens the online lobby (or start menu)", wait_for(watcher, "() => window.__game.scene.isActive('Lobby') || window.__game.scene.isActive('Menu')", 10))
    check("online: no page errors", not A.errs and not B.errs, str((A.errs + B.errs)[:2]))
    actx.close(); bctx.close()

with sync_playwright() as p:
    br = p.chromium.launch()
    if ONLY in ("all", "phone"): solo_run(br, True)
    if ONLY in ("all", "small"): solo_run(br, True, (740, 360))  # small Android phone
    if ONLY in ("all", "desktop"): solo_run(br, False)
    if ONLY in ("all", "online"): online_spectate(br)
    br.close()
print("\nTABLE (screen | old phone text | new phone text | tap works)")
for row in table: print(" | ".join(row))
print(f"\n{sum(results)}/{len(results)} checks passed")
sys.exit(0 if all(results) else 1)
