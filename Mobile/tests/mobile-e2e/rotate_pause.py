"""Test 2: a solo run, rotate the phone upright and back (iPhone-style late sizes), 3 times:
the run pauses while upright, the picture is back after rotating, a real TAP on Resume continues it."""
import sys, time, io
from playwright.sync_api import sync_playwright
from PIL import Image
URL, OUT = sys.argv[1].rstrip("/"), sys.argv[2]
results = []
def check(name, ok, detail=""):
    results.append(bool(ok)); print(("PASS " if ok else "FAIL ") + name + (f"  ({detail})" if detail else ""), flush=True)
IOS_LATE = open(__file__.replace("rotate_pause.py", "ios_late.js")).read()
def orient(cdp, w, h, landscape):
    cdp.send("Emulation.setDeviceMetricsOverride", {"width": w if landscape else h, "height": h if landscape else w, "deviceScaleFactor": 3, "mobile": True,
        "screenWidth": w if landscape else h, "screenHeight": h if landscape else w,
        "screenOrientation": {"type": "landscapePrimary" if landscape else "portraitPrimary", "angle": 90 if landscape else 0}})
def colours(pg):
    b = pg.locator("#game canvas").bounding_box()
    return len(set(Image.open(io.BytesIO(pg.screenshot(clip=b))).convert("RGB").resize((64, 36)).getdata()))
ST = "() => ({ paused: !!window.__scene?.pauseMenu?.isOpen, rotate: document.getElementById('rotate-overlay').classList.contains('show'), t: window.__scene?.transport?.world?.match?.elapsed, alive: window.__scene?.transport?.getLocalPlayer?.()?.alive })"
with sync_playwright() as p:
    br = p.chromium.launch(); W, H = 844, 390
    ctx = br.new_context(viewport={"width": W, "height": H}, device_scale_factor=3, is_mobile=True, has_touch=True)
    ctx.add_init_script(IOS_LATE)
    pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:150]))
    cdp = ctx.new_cdp_session(pg); orient(cdp, W, H, True)
    pg.goto(URL + "/?tough", wait_until="domcontentloaded", timeout=180000)
    pg.wait_for_function("() => !document.getElementById('boot-loading') && window.__scene?.transport", timeout=180000); time.sleep(2)
    for i in range(3):
        orient(cdp, W, H, False); time.sleep(1.5)
        a = pg.evaluate(ST); time.sleep(0.8); a2 = pg.evaluate(ST)
        stopped = a["t"] == a2["t"]
        orient(cdp, W, H, True); time.sleep(2.2)
        b = pg.evaluate(ST); col = colours(pg)
        box = pg.locator("#game canvas").bounding_box()
        pg.touchscreen.tap(box["x"] + box["width"] * 240 / 480, box["y"] + box["height"] * 89 / 270); time.sleep(0.6)
        c = pg.evaluate(ST); time.sleep(1.0); c2 = pg.evaluate(ST)
        pg.screenshot(path=f"{OUT}/rotpause_{i+1}.png")
        check(f"solo rotate #{i+1}: paused + clock stopped while upright, picture back after, TAP Resume continues",
              a["rotate"] and a["paused"] and stopped and not b["rotate"] and b["paused"] and col >= 40 and not c["paused"] and c2["t"] > c["t"],
              f"upright={a} stopped={stopped} back={b} colours={col} afterTap={c} later_t={c2['t']}")
    check("no page errors", not errs, str(errs[:2]))
    br.close()
print(f"\n{sum(results)}/{len(results)} checks passed")
