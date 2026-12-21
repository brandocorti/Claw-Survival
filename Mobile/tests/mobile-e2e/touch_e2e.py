"""End-to-end touch check in phone-mode Chromium (real touch events via DevTools protocol)."""
import sys, time
from playwright.sync_api import sync_playwright

URL = sys.argv[1]
OUT = sys.argv[2]
results = []

def check(name, ok, detail=""):
    results.append(ok)
    print(("PASS " if ok else "FAIL ") + name + (f"  ({detail})" if detail else ""))

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=3, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL + "?fast&tough", wait_until="networkidle"); time.sleep(2)
    cdp = ctx.new_cdp_session(page)

    def touch(kind, points):
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, x, y in points]})

    def hero():
        return page.evaluate("() => { const p = window.__scene?.transport?.getLocalPlayer?.(); return p ? {x: p.x, y: p.y, rolling: p.rolling, alive: p.alive, moving: p.moving, dirY: Math.sin(p.moveAngle || 0), input: window.__scene.lastInput} : null; }")

    # Start a run: tap "Start run".
    box = page.locator("#game canvas").bounding_box()
    page.touchscreen.tap(box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.448); time.sleep(2.5)
    page.evaluate("""() => {
      window.__rollStarts = 0; window.__cards = 0; let was = false;
      const tick = () => {
        const sc = window.__scene; const p = sc?.transport?.getLocalPlayer?.();
        if (p) { if (p.rolling && !was) window.__rollStarts++; was = p.rolling; }
        if (sc?.cardScreen?.shown && !sc.__picking) { sc.__picking = true; window.__cards++;
          setTimeout(() => { sc.cardScreen.choose(0); sc.__picking = false; }, 450); }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }""")
    check("game started, touch layer present", page.evaluate("() => window.__scene?.scene?.key === 'Game' && !!document.getElementById('touch-layer')"))
    # The run starts with no card screen etc.; dismiss anything that blocks just in case.
    h0 = hero()
    state = lambda: page.evaluate("() => { const sc = window.__scene; return {blocked: sc.touch?.model?.blocked, cards: !!sc.cardScreen.shown, shop: sc.shopPanel.isOpen, pause: sc.pauseMenu.isOpen, intro: sc.bossIntro.isPlaying, over: sc.runIsOver(), mover: !!sc.touch?.model?.mover, fingers: sc.touch?.model?.fingers?.size}; }")
    page.evaluate("""() => {
      window.__finger = (type, id, x, y) => window.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
      window.__swipe = async (id, x0, y, dx, steps, gap) => {
        for (let i = 1; i <= steps; i++) { window.__finger('pointermove', id, x0 + dx * i / steps, y); await new Promise(r => setTimeout(r, gap)); }
      };
    }""")
    def wait_free():
        for _ in range(100):
            st = state()
            if not (st["blocked"] or st["cards"]):
                time.sleep(0.05)
                if not state()["cards"]:
                    return
            time.sleep(0.1)

    wait_free()
    # 1. Drag up and hold: hero walks up.
    for attempt in range(3):
        wait_free()
        touch("touchStart", [(1, 300, 250)])
        for i in range(1, 6):
            touch("touchMove", [(1, 300, 250 - i * 10)]); time.sleep(0.03)
        ring = page.evaluate("() => document.querySelector('#touch-layer .touch-ring').classList.contains('show')")
        time.sleep(0.3)
        h1 = hero()
        interrupted = state()["cards"]
        if not interrupted:
            break
        touch("touchEnd", []); print("   (a level-up card screen interrupted the drag; retrying)")
    check("joystick ring shows under the finger", ring)
    check("drag up -> the game receives 'walk up' and the hero walks", h1["input"]["moveY"] == -1 and h1["moving"] and h1["dirY"] < -0.9, f"input {h1['input']['moveX']},{h1['input']['moveY']} moving={h1['moving']}")

    # 2. Lift: hero stops.
    touch("touchEnd", [])
    time.sleep(0.2); ha = hero(); time.sleep(0.5); hb = hero()
    check("lift finger -> hero stops", abs(hb["x"] - ha["x"]) < 0.5 and abs(hb["y"] - ha["y"]) < 0.5, f"moved {abs(hb['y']-ha['y']):.2f}")
    check("ring hidden after lift", not page.evaluate("() => document.querySelector('#touch-layer .touch-ring').classList.contains('show')"))

    wait_free()
    # 3. Walk right slowly (finger moves 150 px over ~1.5 s): no roll.
    touch("touchStart", [(1, 200, 200)])
    rolled = False
    for i in range(1, 31):
        touch("touchMove", [(1, 200 + i * 5, 200)]); time.sleep(0.05)
        rolled = rolled or hero()["rolling"]
    touch("touchEnd", [])
    check("slow walk right -> no roll", not rolled)

    # 4. Fast long swipe left -> right: exactly one roll.
    time.sleep(1.0); wait_free()
    before = page.evaluate("() => window.__rollStarts")
    page.evaluate("async () => { window.__finger('pointerdown', 7, 150, 200); await window.__swipe(7, 150, 202, 360, 8, 15); }")
    time.sleep(0.6)
    page.evaluate("() => window.__finger('pointerup', 7, 510, 202)")
    starts = page.evaluate("() => window.__rollStarts") - before
    check("fast swipe -> exactly one roll", starts == 1, f"roll starts seen: {starts}")

    # 5. Two fingers: walk down with finger 1, swipe with finger 2 -> roll while walking.
    for attempt in range(4):
        cards_before = page.evaluate("() => window.__cards")
        time.sleep(1.0); wait_free()
        touch("touchStart", [(1, 250, 150)]); page.evaluate("() => { const p = window.__scene.transport.getLocalPlayer(); p.y = Math.min(p.y, 250); }")
        for i in range(1, 6):
            touch("touchMove", [(1, 250, 150 + i * 10)]); time.sleep(0.03)
        time.sleep(0.3)
        before2 = page.evaluate("() => window.__rollStarts")
        page.evaluate("async () => { window.__finger('pointerdown', 8, 450, 200); await window.__swipe(8, 450, 200, 320, 8, 15); window.__finger('pointerup', 8, 770, 200); }")
        print("   two-finger state:", page.evaluate("() => { const m = window.__scene.touch.model; return { fingers: [...m.fingers.keys()], mover: m.mover && m.mover.id, blocked: m.blocked, fs: !!document.fullscreenElement, cards: !!window.__scene.cardScreen.shown }; }"))
        time.sleep(0.3)
        rolled2 = page.evaluate("() => window.__rollStarts") - before2 == 1
        hm1 = hero(); time.sleep(0.4); hm2 = hero()
        touch("touchEnd", [])
        if page.evaluate("() => window.__cards") == cards_before and not state()["cards"]:
            break
        touch("touchEnd", []); print("   (a level-up card screen interrupted the two-finger step; retrying)")
    check("two fingers: swipe with 2nd finger rolls", rolled2)
    check("two fingers: still walking down after the roll", hm2["input"]["moveY"] == 1 and hm2["moving"] and hm2["dirY"] > 0.9, f"input {hm2['input']['moveX']},{hm2['input']['moveY']} moving={hm2['moving']}")

    wait_free()
    # 6. Pause button opens and closes the pause menu; while paused, drags do nothing.
    page.evaluate("() => { window.__pauseClicks = 0; document.querySelector('#touch-layer .touch-pause').addEventListener('click', () => window.__pauseClicks++); }")
    page.locator("#touch-layer .touch-pause").tap(); time.sleep(0.3)
    print("   pause clicks after 1st tap:", page.evaluate("() => window.__pauseClicks"))
    paused = page.evaluate("() => window.__scene.pauseMenu.isOpen")
    touch("touchStart", [(1, 60, 360)]); touch("touchMove", [(1, 60, 330)]); time.sleep(0.2)
    ring_paused = page.evaluate("() => document.querySelector('#touch-layer .touch-ring').classList.contains('show')")
    touch("touchEnd", [])
    page.screenshot(path=f"{OUT}/touch_paused.png")
    page.locator("#touch-layer .touch-pause").tap(); time.sleep(0.3)
    check("pause button opens the pause menu", paused)
    check("no joystick while paused", not ring_paused)
    print("   pause clicks after 2nd tap:", page.evaluate("() => window.__pauseClicks"), "cards picked:", page.evaluate("() => window.__cards"))
    check("pause button closes it again", not page.evaluate("() => window.__scene.pauseMenu.isOpen"))

    # Screenshot with the joystick visible.
    touch("touchStart", [(1, 250, 260)]); touch("touchMove", [(1, 285, 235)]); time.sleep(0.2)
    page.screenshot(path=f"{OUT}/touch_joystick.png")
    touch("touchEnd", [])
    check("no page errors", not errors, "; ".join(errors)[:200])
    ctx.close()

    # Desktop: no touch layer, keyboard still moves the hero.
    dctx = b.new_context(viewport={"width": 1280, "height": 720})
    d = dctx.new_page(); d.goto(URL + "?fast&tough", wait_until="networkidle"); time.sleep(2)
    d.keyboard.press("Enter"); time.sleep(2.5)
    if d.evaluate("() => window.__scene?.scene?.key") != "Game":
        bx = d.locator("#game canvas").bounding_box(); d.mouse.click(bx["x"] + bx["width"] / 2, bx["y"] + bx["height"] * 0.448); time.sleep(2.5)
    d.evaluate("() => { const t = () => { const sc = window.__scene; const cs = sc?.cardScreen; if (cs?.shown && !sc.__p) { sc.__p = 1; setTimeout(() => { cs.choose(0); sc.__p = 0; }, 300); } requestAnimationFrame(t); }; requestAnimationFrame(t); }")
    for attempt in range(3):
        while d.evaluate("() => !!window.__scene.cardScreen.shown"): time.sleep(0.2)
        dy0 = d.evaluate("() => window.__scene.transport.getLocalPlayer().y")
        d.keyboard.down("w"); time.sleep(0.5)
        interrupted = d.evaluate("() => !!window.__scene.cardScreen.shown")
        d.keyboard.up("w")
        dy1 = d.evaluate("() => window.__scene.transport.getLocalPlayer().y")
        if not interrupted: break
        print("   (desktop: a level-up card screen interrupted W; retrying)")
    if not dy1 < dy0 - 5:
        print("   desktop state:", d.evaluate("() => { const sc = window.__scene; const p = sc.transport.getLocalPlayer(); return { alive: p.alive, input: sc.lastInput, cards: !!sc.cardScreen.shown, pause: sc.pauseMenu.isOpen, y: p.y }; }"))
    check("desktop: no touch layer", not d.evaluate("() => !!document.getElementById('touch-layer')"))
    check("desktop: W still walks up", dy1 < dy0 - 5, f"y {dy0:.1f} -> {dy1:.1f}")
    b.close()

print(f"\n{sum(results)}/{len(results)} checks passed")
