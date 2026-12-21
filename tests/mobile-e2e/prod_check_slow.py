"""The FRIEND'S link (production build, no debug hooks): everything visible from the page itself."""
import sys, time
from playwright.sync_api import sync_playwright
URL = sys.argv[1].rstrip("/"); OUT = sys.argv[2]
results = []
def check(name, ok, detail=""):
    results.append(bool(ok)); print(("PASS " if ok else "FAIL ") + name + (f"  ({detail})" if detail else ""), flush=True)
def wait_for(page, js, timeout=180):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if page.evaluate(js): return True
        except Exception: pass
        time.sleep(0.25)
    return False
def phone(br, w=844, h=390, dpr=3):
    ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr, is_mobile=True, has_touch=True)
    ctx.set_default_timeout(240000); pg = ctx.new_page(); pg.errors = []; pg.on("pageerror", lambda e: pg.errors.append(str(e))); return ctx, pg
with sync_playwright() as p:
    br = p.chromium.launch()
    # Solo on the friend's link: no flags.
    ctx, pg = phone(br); pg.goto(URL + "/", wait_until="load", timeout=240000); wait_for(pg, "() => [...document.images].some(i => i.complete && i.naturalWidth > 0 && /title/i.test(i.src))", 240); time.sleep(1)
    box = pg.locator("#game canvas").bounding_box()
    check("friend link: game loads and fills the phone height", box and abs(box["height"] - 390) < 2, f"{box['width']:.0f}x{box['height']:.0f}")
    check("friend link: no debug hooks exposed (production build)", not pg.evaluate("() => !!window.__game || !!window.__scene"))
    pg.screenshot(path=OUT + "/friend_menu.png")
    pg.touchscreen.tap(box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.448)
    check("friend link: tapping START RUN starts a solo run (touch controls appear)", wait_for(pg, "() => !!document.getElementById('touch-layer')", 10))
    time.sleep(1); pg.screenshot(path=OUT + "/friend_solo.png")
    ctx.close()
    ctx, pg = phone(br, 390, 844, 3); pg.goto(URL + "/", wait_until="load", timeout=240000); time.sleep(2)
    check("friend link: portrait shows ROTATE YOUR PHONE", pg.evaluate("() => document.getElementById('rotate-overlay')?.classList.contains('show')"))
    ctx.close()
    # Rooms on the friend's link: create, join by code, join by link, start.
    actx, A = phone(br); bctx, B = phone(br, 915, 412, 2.625)
    for x in (A, B): x.goto(URL + "/", wait_until="load", timeout=240000)
    for x in (A, B): wait_for(x, "() => [...document.images].some(i => i.complete && i.naturalWidth > 0 && /title/i.test(i.src))", 240)
    time.sleep(1)
    for x in (A, B):
        b = x.locator("#game canvas").bounding_box(); x.touchscreen.tap(b["x"] + b["width"] / 2, b["y"] + b["height"] * 0.448 + 0.0815 * b["height"])
    check("friend link: tapping PLAY ONLINE opens the lobby on both phones", all(wait_for(x, "() => !!document.querySelector('#lobby-name')", 10) for x in (A, B)))
    wait_for(A, "() => !!document.querySelector('#lobby-name')", 240)
    A.fill("#lobby-name", "ME"); A.click("#lobby button[data-act=create]")
    wait_for(A, "() => !!document.querySelector('#lobby .code')?.textContent.trim()", 240); code = A.evaluate("() => document.querySelector('#lobby .code')?.textContent?.trim() || ''")
    check("friend link: create room shows a 4-character code", len(code) == 4, code)
    B.fill("#lobby-name", "FRIEND"); B.fill("#lobby-code", code); B.click("#lobby button[data-act=join]")
    check("friend link: friend joins by code; both listed on both phones",
          wait_for(A, "() => document.querySelectorAll('#lobby li').length === 2") and wait_for(B, "() => document.querySelectorAll('#lobby li').length === 2"))
    A.click("#lobby button[data-act=start]")
    check("friend link: host taps Start -> both games start (touch controls on both)", all(wait_for(x, "() => !!document.getElementById('touch-layer') && !document.querySelector('#lobby-name')", 15) for x in (A, B)))
    time.sleep(2); B.screenshot(path=OUT + "/friend_online.png")
    actx.close(); bctx.close()
    # Join with the ?room=CODE link.
    actx, A = phone(br); A.goto(URL + "/?online", wait_until="load", timeout=240000)
    wait_for(A, "() => !!document.querySelector('#lobby-name')", 240)
    A.fill("#lobby-name", "ME"); A.click("#lobby button[data-act=create]")
    wait_for(A, "() => !!document.querySelector('#lobby .code')?.textContent.trim()", 240); code = A.evaluate("() => document.querySelector('#lobby .code')?.textContent?.trim() || ''")
    bctx, B = phone(br, 915, 412, 2.625); B.goto(URL + f"/?room={code}", wait_until="load", timeout=240000)
    filled = wait_for(B, f"() => document.querySelector('#lobby-code')?.value === '{code}'", 10)
    check("friend link: ?room=CODE opens the lobby with the code filled in", filled)
    B.fill("#lobby-name", "FRIEND"); B.click("#lobby button[data-act=join]")
    check("friend link: joined by link; both listed", wait_for(A, "() => document.querySelectorAll('#lobby li').length === 2"))
    errs = A.errors + B.errors
    check("friend link: no page errors", not errs, "; ".join(errs)[:200])
    br.close()
print(f"\n{sum(results)}/{len(results)} checks passed")
