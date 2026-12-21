import sys, time
from playwright.sync_api import sync_playwright
URL = sys.argv[1].rstrip("/")
with sync_playwright() as p:
    br = p.chromium.launch(); ctx = br.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=3, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL + "/?fast&round=3&tough", wait_until="networkidle"); time.sleep(2)
    b = pg.locator("#game canvas").bounding_box(); pg.touchscreen.tap(b["x"] + b["width"] / 2, b["y"] + b["height"] * 0.448)
    pg.evaluate("() => { const t = () => { const sc = window.__scene; const cs = sc?.cardScreen; if (cs?.shown && !sc.__p) { sc.__p = 1; setTimeout(() => { cs.choose(0); sc.__p = 0; }, 400); } requestAnimationFrame(t); }; requestAnimationFrame(t); }")
    end = time.time() + 120; seen = False
    while time.time() < end and not seen:
        seen = pg.evaluate("() => (window.__scene?.transport?.world?.enemies || []).some(e => e.type === 'crabKing')"); time.sleep(0.5)
    print(("PASS" if seen else "FAIL") + " Crab King appears at the end of round 3"); R=[seen]
    pg.screenshot(path=sys.argv[2] + "/crabking.png"); print(("PASS" if not errs else "FAIL") + " no page errors"); R.append(not errs); br.close(); print(f"\n{sum(R)}/{len(R)} checks passed")
