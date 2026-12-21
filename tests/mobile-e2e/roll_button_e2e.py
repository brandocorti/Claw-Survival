"""The round ROLL button: geometry, one tap = one roll, cooldown, two thumbs, hidden states, online."""
import sys, time
from playwright.sync_api import sync_playwright

URL, OUT = sys.argv[1].rstrip("/"), sys.argv[2]
ONLY = sys.argv[3] if len(sys.argv) > 3 else None
results = []

def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  ({detail})" if detail else ""), flush=True)

def wait_for(page, js, timeout=20):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if page.evaluate(js): return True
        except Exception: pass
        time.sleep(0.2)
    return False

MONITOR = """() => { window.__rolls = 0; window.__autoPick = window.__autoPick ?? true; let was = false;
  const t = () => { const sc = window.__scene; const p = sc?.transport?.getLocalPlayer?.(); if (p) { if (p.rolling && !was) window.__rolls++; was = p.rolling; }
    const cs = sc?.cardScreen; if (window.__autoPick && cs?.shown && !sc.__p) { sc.__p = 1; setTimeout(() => { if (cs.shown && window.__autoPick) cs.choose(0); sc.__p = 0; }, 300); }
    requestAnimationFrame(t); };
  requestAnimationFrame(t); }"""
FREE = "() => !window.__scene.cardScreen.shown && !document.querySelector('#touch-layer .touch-roll').classList.contains('hidden')"
BTN = """() => { const b = document.querySelector('#touch-layer .touch-roll'); if (!b) return null; const r = b.getBoundingClientRect(); const cs = getComputedStyle(b);
  return { visible: !b.classList.contains('hidden') && r.width > 0, x: r.left, y: r.top, w: r.width, h: r.height, radius: cs.borderRadius,
           cooldown: parseFloat(b.style.getPropertyValue('--cooldown') || '0'), cooling: b.classList.contains('cooling') }; }"""

def phone(br, w, h, dpr):
    ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); pg.errors = []
    pg.on("pageerror", lambda e: pg.errors.append(str(e)))
    return ctx, pg

def start_solo(pg, query=""):
    pg.goto(URL + "/" + query, wait_until="networkidle"); time.sleep(2)
    box = pg.locator("#game canvas").bounding_box()
    pg.touchscreen.tap(box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.448)
    wait_for(pg, "() => window.__scene?.scene?.key === 'Game' && !!window.__scene.transport.getLocalPlayer()", 10)
    pg.evaluate("() => document.fullscreenElement && document.exitFullscreen()")
    pg.evaluate(MONITOR)
    time.sleep(0.5)

def tap_button(pg, cdp=None, hold=0.05, finger=7):
    b = pg.evaluate(BTN)
    x, y = b["x"] + b["w"] / 2, b["y"] + b["h"] / 2
    if cdp is None:
        cdp = pg.context.new_cdp_session(pg)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y, "id": finger}]})
    time.sleep(hold)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})

def run(name):
    return ONLY is None or ONLY == name

with sync_playwright() as p:
    br = p.chromium.launch()

    if run("1"):
        print("--- 1. shape, size, position")
        for name, w, h, dpr in [("iPhone SE", 667, 375, 2), ("iPhone 14", 844, 390, 3), ("Pixel 7", 915, 412, 2.625)]:
            ctx, pg = phone(br, w, h, dpr); start_solo(pg, "?tough")
            b = pg.evaluate(BTN)
            c = pg.locator("#game canvas").bounding_box(); zoom = c["width"] / 480
            boss_top = c["y"] + 246 * zoom
            mini_left = c["x"] + 419 * zoom
            ok = (b["visible"] and b["w"] >= 64 and abs(b["w"] - b["h"]) < 0.5 and b["radius"] == "50%"
                  and abs((b["x"] + b["w"] / 2) - w / 2) < 1 and b["y"] >= 0 and b["y"] + b["h"] <= h
                  and b["y"] + b["h"] < boss_top and b["x"] + b["w"] < mini_left and b["x"] > c["x"] + 170 * zoom)
            check(f"{name}: round {b['w']:.0f}px button, bottom centre, clear of boss bar / minimap / hint / pause", ok,
                  f"button y {b['y']:.0f}-{b['y']+b['h']:.0f}, boss bar from {boss_top:.0f}, centre {b['x']+b['w']/2:.0f} of {w/2:.0f}")
            pg.screenshot(path=f"{OUT}/rollbtn_{name.replace(' ', '')}.png")
            ctx.close()

    if run("2"):
        print("--- 2. one tap = one roll, hold, cooldown")
        ctx, pg = phone(br, 844, 390, 3); start_solo(pg, "?tough")
        cdp = ctx.new_cdp_session(pg)
        wait_for(pg, FREE, 5); r0 = pg.evaluate("() => window.__rolls"); tap_button(pg, cdp); time.sleep(0.6)
        check("one tap = exactly one roll", pg.evaluate("() => window.__rolls") - r0 == 1, f"{pg.evaluate('() => window.__rolls') - r0} rolls")
        time.sleep(1.0)
        wait_for(pg, FREE, 5); r0 = pg.evaluate("() => window.__rolls"); tap_button(pg, cdp, hold=2.0); time.sleep(0.4)
        check("holding the button for 2 s = still one roll", pg.evaluate("() => window.__rolls") - r0 == 1, f"{pg.evaluate('() => window.__rolls') - r0} rolls")
        time.sleep(1.0)
        wait_for(pg, FREE, 5); r0 = pg.evaluate("() => window.__rolls"); tap_button(pg, cdp); time.sleep(0.1)
        cool = pg.evaluate(BTN)
        tap_button(pg, cdp); time.sleep(0.6)
        check("a second tap during the roll/cooldown does nothing", pg.evaluate("() => window.__rolls") - r0 == 1, f"{pg.evaluate('() => window.__rolls') - r0} rolls")
        check("the cooldown ring shows right after a roll", cool["cooling"] and cool["cooldown"] > 0.3, f"cooldown {cool['cooldown']}")
        ready = wait_for(pg, "() => { const b = document.querySelector('#touch-layer .touch-roll'); return !b.classList.contains('cooling'); }", 3)
        check("the ring empties and the button is ready again", ready)
        wait_for(pg, FREE, 5); r0 = pg.evaluate("() => window.__rolls"); tap_button(pg, cdp); time.sleep(0.6)
        check("ready again = rolls again", pg.evaluate("() => window.__rolls") - r0 == 1)
        check("no page errors (2)", not pg.errors, "; ".join(pg.errors)[:200])
        ctx.close()

    if run("3"):
        print("--- 3. walk with one thumb, roll with the other")
        ctx, pg = phone(br, 844, 390, 3); start_solo(pg, "?tough")
        cdp = ctx.new_cdp_session(pg)
        b = pg.evaluate(BTN); bx, by = b["x"] + b["w"] / 2, b["y"] + b["h"] / 2
        tp = lambda kind, pts: cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, x, y in pts]})
        wait_for(pg, FREE, 5)
        tp("touchStart", [(1, 200, 150)])
        for i in range(1, 6): tp("touchMove", [(1, 200 + i * 10, 150)]); time.sleep(0.03)  # walking right
        time.sleep(0.3)
        # Remember which pointer ids pressed the ROLL button (the browser picks the ids).
        pg.evaluate("() => { window.__btnFingers = []; document.querySelector('#touch-layer .touch-roll').addEventListener('pointerdown', e => window.__btnFingers.push(e.pointerId)); }")
        r0 = pg.evaluate("() => window.__rolls")
        tp("touchStart", [(1, 250, 150), (2, bx, by)]); time.sleep(0.05); tp("touchMove", [(1, 250, 150)])  # lifts only thumb 2
        time.sleep(0.15)
        mid = pg.evaluate("() => { const p = window.__scene.transport.getLocalPlayer(); return { rolling: p.rolling, dirX: p.rollDirX }; }")
        time.sleep(0.6)
        after = pg.evaluate("() => ({ input: window.__scene.lastInput, mover: window.__scene.touch.model.mover && window.__scene.touch.model.mover.id, ring: document.querySelector('#touch-layer .touch-ring').getBoundingClientRect() })")
        tp("touchEnd", [])
        button_fingers = pg.evaluate("() => window.__btnFingers || []")
        check("thumb 2 on the button rolls the hero, in the walking direction (right)", pg.evaluate("() => window.__rolls") - r0 == 1 and mid["dirX"] > 0.9, str(mid))
        check("thumb 1 keeps walking afterwards", after["input"]["moveX"] == 1, str(after["input"]))
        check("the joystick stays with thumb 1 (never jumps to the button)",
              after["mover"] is not None and after["mover"] not in button_fingers and len(button_fingers) == 1 and abs(after["ring"]["y"] - by) > 60,
              f"joystick finger {after['mover']}, button finger(s) {button_fingers}")
        ctx.close()

    if run("4"):
        print("--- 4. hidden whenever touches belong to something else")
        vis = lambda pg: pg.evaluate(BTN)["visible"]
        # ?cards=1 starts the run straight away (no menu) with a card offer: no "Start run" tap.
        ctx, pg = phone(br, 844, 390, 3)
        pg.goto(URL + "/?tough&cards=1", wait_until="networkidle")
        wait_for(pg, "() => window.__scene?.scene?.key === 'Game' && !!window.__scene.transport.getLocalPlayer()", 10)
        pg.evaluate("() => { window.__autoPick = false; }"); pg.evaluate(MONITOR)
        wait_for(pg, "() => !!window.__scene.cardScreen.shown", 10); time.sleep(0.5)
        check("hidden during a level-up card choice", not vis(pg))
        pg.evaluate("() => { window.__autoPick = true; window.__scene.cardScreen.choose(0); }")
        check("back after picking the card", wait_for(pg, "() => !document.querySelector('#touch-layer .touch-roll').classList.contains('hidden')", 5))
        pg.locator("#touch-layer .touch-pause").tap(); time.sleep(0.3)
        check("hidden while the pause menu is open", not vis(pg))
        pg.locator("#touch-layer .touch-pause").tap(); time.sleep(0.3)
        check("back after closing the pause menu", vis(pg))
        pg.evaluate("() => document.fullscreenElement && document.exitFullscreen()"); time.sleep(0.4)
        pg.set_viewport_size({"width": 390, "height": 844}); time.sleep(0.6)
        check("hidden behind the rotate screen", not vis(pg))
        pg.set_viewport_size({"width": 844, "height": 390}); time.sleep(0.6)
        pg.evaluate("() => window.__scene.pauseMenu.isOpen && window.__scene.pauseMenu.close()"); time.sleep(0.3)
        check("back in landscape", vis(pg))
        pg.evaluate("() => { const p = window.__scene.transport.getLocalPlayer(); p.health = 0; p.alive = false; }"); time.sleep(0.8)
        check("hidden on the end screen", not vis(pg))
        ctx.close()
        ctx, pg = phone(br, 844, 390, 3)
        # Record every frame from page load: is the boss entrance playing, and is ROLL visible then?
        ctx.add_init_script("""window.__intro = { frames: 0, visible: 0 }; const tick = () => { const sc = window.__scene;
          if (sc?.bossIntro?.isPlaying) { window.__intro.frames++; const b = document.querySelector('#touch-layer .touch-roll');
            if (b && !b.classList.contains('hidden')) window.__intro.visible++; } requestAnimationFrame(tick); }; requestAnimationFrame(tick);""")
        pg.goto(URL + "/?boss&tough", wait_until="networkidle")
        wait_for(pg, "() => window.__intro.frames > 0 && !window.__scene.bossIntro.isPlaying", 20)
        intro = pg.evaluate("() => window.__intro")
        check("hidden during the boss entrance animation (every frame)", intro["frames"] > 0 and intro["visible"] == 0, f"{intro['frames']} entrance frames, ROLL visible in {intro['visible']}")
        check("back once the boss fight starts", wait_for(pg, "() => !window.__scene.bossIntro.isPlaying && !document.querySelector('#touch-layer .touch-roll').classList.contains('hidden')", 15))
        b = pg.evaluate(BTN); c = pg.locator("#game canvas").bounding_box()
        check("during the boss fight it stays above the boss health bar", b["y"] + b["h"] < c["y"] + 246 * c["width"] / 480)
        pg.screenshot(path=f"{OUT}/rollbtn_boss.png")
        ctx.close()

    if run("5"):
        print("--- 5. desktop unchanged")
        ctx = br.new_context(viewport={"width": 1280, "height": 720}); pg = ctx.new_page()
        pg.goto(URL + "/?tough", wait_until="networkidle"); time.sleep(2)
        bx = pg.locator("#game canvas").bounding_box(); pg.mouse.click(bx["x"] + bx["width"] / 2, bx["y"] + bx["height"] * 0.448)
        wait_for(pg, "() => window.__scene?.scene?.key === 'Game'", 10); pg.evaluate(MONITOR); time.sleep(0.5)
        check("desktop: no ROLL button", pg.evaluate("() => !document.querySelector('.touch-roll')"))
        r0 = pg.evaluate("() => window.__rolls"); pg.keyboard.press("Space"); time.sleep(0.6)
        check("desktop: Space still rolls", pg.evaluate("() => window.__rolls") - r0 == 1)
        ctx.close()

    if run("6"):
        print("--- 6. online: two phones, also after a reconnect")
        actx, A = phone(br, 844, 390, 3); bctx, B = phone(br, 915, 412, 2.625)
        A.goto(URL + "/?online&fast", wait_until="networkidle"); B.goto(URL + "/?online", wait_until="networkidle")
        A.fill("#lobby-name", "ANA"); A.click("#lobby button[data-act=create]")
        wait_for(A, "() => !!document.querySelector('#lobby .code')?.textContent.trim()"); code = A.evaluate("() => document.querySelector('#lobby .code').textContent.trim()")
        B.fill("#lobby-name", "BEA"); B.fill("#lobby-code", code); B.click("#lobby button[data-act=join]")
        wait_for(A, "() => document.querySelectorAll('#lobby li').length === 2"); A.click("#lobby button[data-act=start]")
        for x in (A, B):
            wait_for(x, "() => window.__scene?.online === true && !!window.__scene.transport.getLocalPlayer()", 20)
            x.evaluate(MONITOR)
        time.sleep(1)
        # The server's own snapshots (not the local prediction) must show B rolling.
        B.evaluate("""() => { window.__serverRolls = 0; const t = window.__scene.transport; const orig = t.acceptSnapshot.bind(t); let was = false;
          t.acceptSnapshot = (snap, now) => { const me = snap.players.find(p => p.id === t.localPlayerId); if (me) { if (me.rolling && !was) window.__serverRolls++; was = me.rolling; } return orig(snap, now); }; }""")
        check("online: the ROLL button is shown", B.evaluate(BTN)["visible"])
        wait_for(B, FREE, 10); tap_button(B); time.sleep(1.0)
        check("online: tapping ROLL makes the SERVER roll the hero", B.evaluate("() => window.__serverRolls") == 1, f"server rolls {B.evaluate('() => window.__serverRolls')}")
        bctx.set_offline(True); time.sleep(3); bctx.set_offline(False)
        back = wait_for(B, "() => !window.__scene.transport.reconnecting && window.__scene.transport.lastSnapshotAt !== null", 15); time.sleep(1.0)
        wait_for(B, FREE, 10); n0 = B.evaluate("() => window.__serverRolls"); tap_button(B); time.sleep(1.0)
        check("online: after a reconnect, ROLL still works on the server", back and B.evaluate("() => window.__serverRolls") - n0 == 1)
        check("no page errors (6)", not (A.errors + B.errors), "; ".join(A.errors + B.errors)[:200])
        actx.close(); bctx.close()
    br.close()

print(f"\n{sum(results)}/{len(results)} checks passed")
