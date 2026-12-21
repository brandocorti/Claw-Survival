"""Test 4: the phone takes the graphics (WebGL context) away.
 a) given back: the game draws again by itself, the run continues, the notice goes away;
 b) never given back: within ~3 s a clear notice with a TAP TO RELOAD button (never a silent blank)."""
import sys, time, io
from playwright.sync_api import sync_playwright
from PIL import Image
URL, OUT = sys.argv[1].rstrip("/"), sys.argv[2]
results = []
def check(name, ok, detail=""):
    results.append(bool(ok)); print(("PASS " if ok else "FAIL ") + name + (f"  ({detail})" if detail else ""), flush=True)
def colours(pg):
    b = pg.locator("#game canvas").bounding_box()
    img = Image.open(io.BytesIO(pg.screenshot(clip=b))).convert("RGB")
    return len(set(img.resize((64, 36)).getdata()))
OV = "() => { const o = document.getElementById('graphics-overlay'); const b = o?.querySelector('button'); return { show: !!o?.classList.contains('show'), failed: !!o?.classList.contains('failed'), title: o?.querySelector('.gfx-title')?.textContent, btn: !!b && getComputedStyle(b).display !== 'none' }; }"
with sync_playwright() as p:
    br = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
    ctx = br.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=3, is_mobile=True, has_touch=True)
    for case in ["restored", "never"]:
        pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:150]))
        pg.goto(URL + "/?tough", wait_until="domcontentloaded", timeout=180000)
        pg.wait_for_function("() => !document.getElementById('boot-loading') && window.__scene?.transport", timeout=180000); time.sleep(2)
        webgl = pg.evaluate("() => window.__game.renderer.type === 2")
        before = colours(pg)
        pg.evaluate("() => { window.__ext = window.__game.renderer.gl.getExtension('WEBGL_lose_context'); window.__ext.loseContext(); }")
        time.sleep(0.8); ov1 = pg.evaluate(OV)
        if case == "restored":
            pg.evaluate("() => window.__ext.restoreContext()"); time.sleep(2.5)
            ov2 = pg.evaluate(OV); after = colours(pg)
            t0 = pg.evaluate("() => window.__scene.transport.world.match.elapsed"); time.sleep(1)
            going = pg.evaluate("() => window.__scene.transport.world.match.elapsed") > t0
            pg.screenshot(path=f"{OUT}/ctx_restored.png")
            check("graphics lost then given back: notice shows, then the game draws again and the run goes on",
                  webgl and ov1["show"] and not ov2["show"] and after >= 40 and going and not errs,
                  f"webgl={webgl} before={before} notice={ov1} after_notice={ov2} colours_after={after} going={going} errs={errs[:2]}")
        else:
            time.sleep(3.2); ov2 = pg.evaluate(OV)
            pg.screenshot(path=f"{OUT}/ctx_never.png")
            reloaded = False
            if ov2["btn"]:
                pg.click("#graphics-overlay button")
                pg.wait_for_function("() => !document.getElementById('graphics-overlay')?.classList.contains('show') && !document.getElementById('boot-loading') && window.__scene?.transport", timeout=180000); time.sleep(2)
                reloaded = colours(pg) >= 40 and not pg.evaluate("() => window.__game.renderer.contextLost")
            check("graphics never given back: 'GRAPHICS LOST' + TAP TO RELOAD within ~4 s, and the button brings the game back",
                  ov1["show"] and ov2["failed"] and ov2["btn"] and ov2["title"] == "GRAPHICS LOST" and reloaded,
                  f"notice={ov1} later={ov2} reloaded={reloaded} errs={errs[:2]}")
        pg.close()
    br.close()
print(f"\n{sum(results)}/{len(results)} checks passed")
