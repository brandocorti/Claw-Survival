"""Phone-size screenshots of the local dev server (like Chrome DevTools device mode)."""
import sys, time
from playwright.sync_api import sync_playwright

URL = sys.argv[1]
OUT = sys.argv[2]

VIEWS = [
    # name, width, height, dpr, mobile
    ("desktop_1280x720", 1280, 720, 1, False),
    ("iphone14_landscape", 844, 390, 3, True),
    ("iphone14_portrait", 390, 844, 3, True),
    ("iphoneSE_landscape", 667, 375, 2, True),
    ("pixel7_landscape", 915, 412, 2.625, True),
    ("iphone15promax_landscape", 932, 430, 3, True),
    ("desktop_tall_600x900", 600, 900, 1, False),
]
R = []

with sync_playwright() as p:
    browser = p.chromium.launch()
    for name, w, h, dpr, mobile in VIEWS:
        ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr,
                                  is_mobile=mobile, has_touch=mobile)
        page = ctx.new_page()
        page.goto(URL, wait_until="networkidle")
        time.sleep(2.5)
        info = page.evaluate("""() => {
          const c = document.querySelector('#game canvas');
          const r = c ? c.getBoundingClientRect() : null;
          const o = document.getElementById('rotate-overlay');
          return {
            coarse: matchMedia('(pointer: coarse)').matches,
            canvas: r ? [Math.round(r.width), Math.round(r.height)] : null,
            rotateShown: o ? o.classList.contains('show') : null,
            scrollable: document.scrollingElement.scrollHeight > innerHeight,
          };
        }""")
        if not mobile: ok = not info["rotateShown"] and info["canvas"] == ([960, 540] if w == 1280 else [480, 270])
        elif h > w: ok = info["rotateShown"]
        else: ok = not info["rotateShown"] and abs(info["canvas"][1] - h) <= 2
        ok = ok and not info["scrollable"]; R.append(ok)
        print(("PASS " if ok else "FAIL ") + name, info)
        page.screenshot(path=f"{OUT}/{name}.png")
        ctx.close()
    browser.close()
print(f"\n{sum(R)}/{len(R)} checks passed")
