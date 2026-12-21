"""Rotation like a real phone: CDP device-metrics emulation with screen orientation (works in full screen,
fires orientationchange), plus iOS-style late size reports, plus WebGL context loss."""
import sys, time, io
from playwright.sync_api import sync_playwright
from PIL import Image

URL, OUT = sys.argv[1].rstrip("/"), sys.argv[2]
MODE = sys.argv[3] if len(sys.argv) > 3 else "all"
LAND = {"iPhone SE": (667, 375, 2), "iPhone 14": (844, 390, 3), "Pixel 7": (915, 412, 2.625)}
issues = []

STATE = """() => { const c = document.querySelector('#game canvas'); const r = c ? c.getBoundingClientRect() : null;
  const o = document.getElementById('rotate-overlay');
  return { canvas: r ? [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] : null,
           rotate: !!o?.classList.contains('show'), vw: innerWidth, vh: innerHeight, fs: !!document.fullscreenElement,
           lost: !!window.__game?.renderer?.contextLost, paused: !!window.__scene?.pauseMenu?.isOpen,
           scene: window.__scene?.scene?.key }; }"""

def picture_ok(pg, st):
    if not st["canvas"] or st["canvas"][2] < 50 or st["canvas"][3] < 50: return False, "canvas too small/missing"
    x, y, w, h = st["canvas"]
    x0, y0 = max(0, x), max(0, y); w = min(w, st["vw"] - x0); h = min(h, st["vh"] - y0)
    if w <= 0 or h <= 0: return False, "canvas off screen"
    img = Image.open(io.BytesIO(pg.screenshot(clip={"x": x0, "y": y0, "width": w, "height": h}))).convert("RGB")
    colors = len(set(img.resize((64, 36)).getdata()))
    return colors > 40, f"{colors} colours"

def orient(cdp, w, h, dpr, landscape):
    cdp.send("Emulation.setDeviceMetricsOverride", {
        "width": w if landscape else h, "height": h if landscape else w, "deviceScaleFactor": dpr, "mobile": True,
        "screenWidth": w if landscape else h, "screenHeight": h if landscape else w,
        "screenOrientation": {"type": "landscapePrimary" if landscape else "portraitPrimary", "angle": 90 if landscape else 0}})

def check(pg, label, portrait, settle=1.0):
    time.sleep(settle)
    st = pg.evaluate(STATE)
    if portrait:
        ok, why = st["rotate"], "rotate screen" if st["rotate"] else "NO rotate screen in portrait"
    else:
        pic, why = picture_ok(pg, st)
        full = st["canvas"] and abs(st["canvas"][3] - st["vh"]) <= 2
        ok = (not st["rotate"]) and pic and full and not st["lost"]
        why = f"{why}, full-height={full}, rotate={st['rotate']}, lost={st['lost']}"
    if not ok:
        issues.append(f"{label}: {why} | {st}")
        pg.screenshot(path=f"{OUT}/r2_{len(issues)}.png")
    return ok

# iOS: innerWidth/innerHeight keep reporting the OLD orientation for a while after rotating.
IOS_LATE = """(() => { let lateUntil = 0, oldW = innerWidth, oldH = innerHeight;
  const realW = Object.getOwnPropertyDescriptor(window, 'innerWidth') || { get() { return document.documentElement.clientWidth; } };
  window.addEventListener('orientationchange', () => { oldW = window.__lastW ?? oldW; oldH = window.__lastH ?? oldH; lateUntil = performance.now() + 500; }, true);
  setInterval(() => { if (performance.now() > lateUntil) { window.__lastW = document.documentElement.clientWidth; window.__lastH = document.documentElement.clientHeight; } }, 50);
  Object.defineProperty(window, 'innerWidth', { configurable: true, get() { return performance.now() < lateUntil ? oldW : document.documentElement.clientWidth; } });
  Object.defineProperty(window, 'innerHeight', { configurable: true, get() { return performance.now() < lateUntil ? oldH : document.documentElement.clientHeight; } });
})();"""

with sync_playwright() as p:
    br = p.chromium.launch()
    cases = []
    for name in LAND:
        for where in ["menu", "solo"]:
            for fs in [False, True]:
                for ios in [False, True]:
                    cases.append((name, where, fs, ios))
    if MODE == "quick": cases = [c for c in cases if c[0] == "iPhone 14"]
    for name, where, fs, ios in cases:
        w, h, dpr = LAND[name]
        ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr, is_mobile=True, has_touch=True)
        if ios: ctx.add_init_script(IOS_LATE)
        pg = ctx.new_page(); pg.errors = []
        pg.on("pageerror", lambda e: pg.errors.append(str(e)))
        cdp = ctx.new_cdp_session(pg)
        orient(cdp, w, h, dpr, True)
        pg.goto(URL + "/?tough", wait_until="networkidle"); time.sleep(1.5)
        if where == "solo":
            b = pg.locator("#game canvas").bounding_box()
            pg.touchscreen.tap(b["x"] + b["width"] / 2, b["y"] + b["height"] * 0.448); time.sleep(1.5)
        if fs:
            pg.evaluate("() => document.documentElement.requestFullscreen?.().catch(() => {})")
            if not pg.evaluate("() => !!document.fullscreenElement"):
                pg.touchscreen.tap(20, h - 20); time.sleep(0.5)  # a tap = user gesture: the game's auto full screen
        else:
            pg.evaluate("() => document.fullscreenElement && document.exitFullscreen()")
        time.sleep(0.5)
        label = f"{name} {where} fs={pg.evaluate('() => !!document.fullscreenElement')} iosLate={ios}"
        before = len(issues)
        for i in range(5):
            orient(cdp, w, h, dpr, False); check(pg, f"{label} #{i+1} portrait", True, 0.3 if i % 2 else 1.0)
            orient(cdp, w, h, dpr, True); check(pg, f"{label} #{i+1} landscape", False, 1.0)
        if where == "solo" and len(issues) == before:
            # Back from portrait the solo run waits paused: Resume must work and the game run on.
            if pg.evaluate("() => window.__scene.pauseMenu.isOpen"):
                pg.evaluate("() => window.__scene.pauseMenu.close()")
            t0 = pg.evaluate("() => window.__scene.transport.world.match.elapsed"); time.sleep(1.0)
            if not pg.evaluate("() => window.__scene.transport.world.match.elapsed") > t0:
                issues.append(f"{label}: game does not run after Resume")
        if pg.errors: issues.append(f"{label}: page errors {pg.errors[:2]}")
        print(f"{label}: {'ok' if len(issues) == before else 'PROBLEM'}", flush=True)
        ctx.close()
    br.close()

print(f"\n{len(issues)} problem(s)")
for s in issues[:14]: print(" -", s[:320])
