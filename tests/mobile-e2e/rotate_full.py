"""Tests 1, 2, 3, 5: rotating like a real phone (CDP orientation emulation, works in full screen),
at the real start menu, in a solo run and online; iPhone-style late sizes; controls placement."""
import sys, time, io
from playwright.sync_api import sync_playwright
from PIL import Image

URL, OUT = sys.argv[1].rstrip("/"), sys.argv[2]
LAND = {"iPhone SE": (667, 375, 2), "iPhone 14": (844, 390, 3), "Pixel 7": (915, 412, 2.625)}
results = []

def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  ({detail})" if detail else ""), flush=True)

STATE = """() => { const c = document.querySelector('#game canvas'); const r = c ? c.getBoundingClientRect() : null;
  const o = document.getElementById('rotate-overlay');
  const btn = (sel) => { const b = document.querySelector(sel); if (!b || b.classList.contains('hidden')) return null; const q = b.getBoundingClientRect(); return [q.left, q.top, q.width, q.height]; };
  const title = [...document.images].find(i => /title/i.test(i.src) && getComputedStyle(i).display !== 'none' && i.getBoundingClientRect().width > 0);
  const t = title ? title.getBoundingClientRect() : null;
  return { canvas: r ? [r.left, r.top, r.width, r.height] : null, rotate: !!o?.classList.contains('show'), vw: innerWidth, vh: innerHeight,
           roll: btn('#touch-layer .touch-roll'), pause: btn('#touch-layer .touch-pause'), title: t ? [t.left, t.top, t.width, t.height] : null,
           lost: !!window.__game?.renderer?.contextLost, paused: !!window.__scene?.pauseMenu?.isOpen, scene: window.__scene?.scene?.key ?? 'Menu' }; }"""

def picture(pg, st):
    if not st["canvas"]: return 0
    x, y, w, h = st["canvas"]
    x0, y0 = max(0, x), max(0, y); w = min(w, st["vw"] - x0); h = min(h, st["vh"] - y0)
    if w <= 1 or h <= 1: return 0
    img = Image.open(io.BytesIO(pg.screenshot(clip={"x": x0, "y": y0, "width": w, "height": h}))).convert("RGB")
    return len(set(img.resize((64, 36)).getdata()))

def orient(cdp, w, h, dpr, landscape):
    cdp.send("Emulation.setDeviceMetricsOverride", {
        "width": w if landscape else h, "height": h if landscape else w, "deviceScaleFactor": dpr, "mobile": True,
        "screenWidth": w if landscape else h, "screenHeight": h if landscape else w,
        "screenOrientation": {"type": "landscapePrimary" if landscape else "portraitPrimary", "angle": 90 if landscape else 0}})

IOS_LATE = """(() => { let lateUntil = 0, oldW = 0, oldH = 0;
  const cw = () => document.documentElement.clientWidth, ch = () => document.documentElement.clientHeight;
  setInterval(() => { if (performance.now() > lateUntil) { oldW = cw(); oldH = ch(); } }, 50);
  window.addEventListener('orientationchange', () => { lateUntil = performance.now() + 500; }, true);
  Object.defineProperty(window, 'innerWidth', { configurable: true, get() { return performance.now() < lateUntil ? oldW : cw(); } });
  Object.defineProperty(window, 'innerHeight', { configurable: true, get() { return performance.now() < lateUntil ? oldH : ch(); } });
})();"""

CTX = {}
def run_case(br, name, where, fs, ios, fast):
    w, h, dpr = LAND[name]
    if name not in CTX: CTX[name] = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr, is_mobile=True, has_touch=True)
    ctx = CTX[name]
    pg = ctx.new_page(); errs = []
    if ios: pg.add_init_script(IOS_LATE)
    pg.on("pageerror", lambda e: errs.append(str(e)[:120]))
    cdp = ctx.new_cdp_session(pg); orient(cdp, w, h, dpr, True)
    if where == "menu":
        pg.goto(URL + "/", wait_until="domcontentloaded", timeout=180000)
    else:
        pg.goto(URL + "/?tough", wait_until="domcontentloaded", timeout=180000)  # dev flag: straight into a solo run
    pg.wait_for_function("() => !document.getElementById('boot-loading')", timeout=180000); time.sleep(1.5)
    if fs:
        pg.touchscreen.tap(w - 30, 30 if where == "menu" else h - 30); time.sleep(0.6)  # a tap: the game's auto full screen
    else:
        pg.evaluate("() => document.fullscreenElement && document.exitFullscreen()"); time.sleep(0.3)
    problems = []
    for i in range(5):
        orient(cdp, w, h, dpr, False); time.sleep(0.15 if fast else 1.0)
        if not fast or i == 4:
            time.sleep(2.2 if fast else 1.2)
            st = pg.evaluate(STATE)
            if not st["rotate"]: problems.append(f"#{i+1} portrait: no rotate screen {st}")
        orient(cdp, w, h, dpr, True); time.sleep(0.15 if fast else 1.0)
        if not fast or i == 4:
            time.sleep(2.2)
            st = pg.evaluate(STATE); colours = picture(pg, st)
            full = st["canvas"] and abs(st["canvas"][3] - st["vh"]) <= 2
            if st["rotate"] or colours < 40 or not full or st["lost"]:
                problems.append(f"#{i+1} landscape: rotate={st['rotate']} colours={colours} full={full} lost={st['lost']}")
    st = pg.evaluate(STATE)
    # 5. controls / title placement after rotating
    if where == "solo":
        c = st["canvas"]
        if not st["pause"] or st["pause"][0] < 0 or st["pause"][1] < 0: problems.append(f"pause button misplaced {st['pause']}")
        if st["paused"]:
            pg.evaluate("() => window.__scene.pauseMenu.close()"); time.sleep(0.3); st = pg.evaluate(STATE)
        r = st["roll"]
        if not r or abs((r[0] + r[2] / 2) - (c[0] + c[2] / 2)) > 2 or r[1] + r[3] > c[1] + c[3]: problems.append(f"ROLL misplaced {r} canvas {c}")
        t0 = pg.evaluate("() => window.__scene.transport.world.match.elapsed"); time.sleep(1.0)
        if not pg.evaluate("() => window.__scene.transport.world.match.elapsed") > t0: problems.append("run does not continue after Resume")
    if where == "menu":
        t = st["title"]; c = st["canvas"]
        if t and not (c[0] - 2 <= t[0] and t[0] + t[2] <= c[0] + c[2] + 2 and c[1] - 2 <= t[1]): problems.append(f"title off the picture {t} canvas {c}")
    if errs: problems.append(f"page errors {errs[:2]}")
    pg.screenshot(path=f"{OUT}/rotfull_{name.replace(' ', '')}_{where}_{'fs' if fs else 'win'}_{'ios' if ios else 'std'}_{'fast' if fast else 'slow'}.png")
    pg.close()
    return problems

with sync_playwright() as p:
    br = p.chromium.launch()
    for name in (LAND if "online-only" not in sys.argv else []):
        for where in ["menu", "solo"]:
            for fs in [False, True]:
                for ios in [False, True]:
                    for fast in [False, True]:
                        probs = run_case(br, name, where, fs, ios, fast)
                        check(f"{name} {where} {'fullscreen' if fs else 'window'} {'iOS-late-size' if ios else 'normal'} {'fast' if fast else 'slow'} x5", not probs, "; ".join(probs)[:300])
    # Online: rotate during a match against a bot; the match goes on, controls work afterwards.
    w, h, dpr = LAND["iPhone 14"]
    ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr, is_mobile=True, has_touch=True)
    ctx.add_init_script(IOS_LATE)
    pg = ctx.new_page(); cdp = ctx.new_cdp_session(pg); orient(cdp, w, h, dpr, True)
    pg.goto(URL + "/?online&bots=1&botsTough", wait_until="domcontentloaded", timeout=180000)
    pg.wait_for_function("() => !!document.querySelector('#lobby-name')", timeout=180000)
    pg.fill("#lobby-name", "ME"); pg.click("#lobby button[data-act=create]")
    try: pg.wait_for_function("() => !!document.querySelector('#lobby button[data-act=start]:not([disabled])')", timeout=90000)
    except Exception:
        pg.screenshot(path=f"{OUT}/online_lobby_stuck.png"); print("lobby text:", pg.evaluate("() => document.getElementById('lobby')?.innerText")); raise
    pg.click("#lobby button[data-act=start]")
    pg.wait_for_function("() => window.__scene?.online === true && !!window.__scene.transport.getLocalPlayer()", timeout=60000); time.sleep(1)
    pg.evaluate("() => { const t = () => { const sc = window.__scene; const cs = sc?.cardScreen; if (cs?.shown && !sc.__p) { sc.__p = 1; setTimeout(() => { cs.choose(0); setTimeout(() => cs.isTargeting && cs.choose(0), 300); sc.__p = 0; }, 300); } requestAnimationFrame(t); }; requestAnimationFrame(t); }")
    probs = []
    TL = "() => [window.__scene?.transport?.lastOwnTick, window.__scene?.transport?.room?.roomId, window.__scene?.scene?.key, window.__scene?.online]"
    print("start:", pg.evaluate(TL), flush=True)
    for i in range(5):
        orient(cdp, w, h, dpr, False); time.sleep(1.5); print(f"#{i+1} portrait:", pg.evaluate(TL), flush=True)
        if not pg.evaluate(STATE)["rotate"]: probs.append(f"#{i+1} no rotate screen")
        orient(cdp, w, h, dpr, True); time.sleep(2.2); print(f"#{i+1} landscape:", pg.evaluate(TL), flush=True)
        st = pg.evaluate(STATE)
        if st["rotate"] or picture(pg, st) < 40: probs.append(f"#{i+1} landscape blank/covered")
    TICK = "() => window.__scene.transport.lastOwnTick ?? -1"  # server tick of the latest snapshot this phone got
    # The arena tick restarts at 0 each round and holds briefly between rounds: "going" = it changes.
    seen = set()
    for _ in range(12):
        seen.add(pg.evaluate(TICK)); time.sleep(0.5)
        if len(seen) > 1: break
    going = len(seen) > 1
    print("online state:", pg.evaluate("() => { const sc = window.__scene; const m = sc.transport.world.match; const p = sc.transport.getLocalPlayer(); return { phase: m.phase, elapsed: m.elapsed, over: sc.runIsOver?.(), end: sc.hud?.endKind, alive: p?.alive, hp: p?.health, card: !!sc.cardScreen?.shown, paused: !!sc.pauseMenu?.isOpen, shop: !!sc.shopPanel?.isOpen, target: !!sc.cardScreen?.isTargeting, tick: sc.transport.lastOwnTick, rec: !!document.getElementById('reconnect-overlay')?.classList.contains('show') }; }"))
    pg.evaluate("() => { const f = (t, x, y) => window.dispatchEvent(new PointerEvent(t, { pointerId: 9, pointerType: 'touch', clientX: x, clientY: y, bubbles: true })); f('pointerdown', 300, 200); f('pointermove', 300, 150); }")
    time.sleep(0.5)
    moving = pg.evaluate("() => window.__scene.lastInput.moveY === -1")
    check("online: rotate 5 times during a match (iOS-late-size): never blank, the match goes on, joystick works after", not probs and going and moving, "; ".join(probs) + f" going={going} moving={moving}")
    ctx.close()
    br.close()

print(f"\n{sum(results)}/{len(results)} checks passed")
