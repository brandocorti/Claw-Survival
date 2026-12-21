"""Test B (normal solo run, NO flags) on the hook-enabled test link + full config comparison with the dev build I played."""
import sys, time, json
from playwright.sync_api import sync_playwright

TEST, DEV = sys.argv[1], sys.argv[2]
results = []

def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  ({detail})" if detail else ""))

def wait_for(page, js, timeout=30):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if page.evaluate(js):
                return True
        except Exception:
            pass
        time.sleep(0.2)
    return False

def normal_run(br, url):
    ctx = br.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=3, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url, wait_until="networkidle")
    wait_for(page, "() => window.__game?.scene?.isActive('Menu')", 30); time.sleep(1)
    menu = page.evaluate("""() => { const m = window.__game.scene.getScene('Menu');
      return m.children.list.filter(o => o.type === 'BitmapText').map(o => o.text); }""")
    box = page.locator("#game canvas").bounding_box()
    page.touchscreen.tap(box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.448)
    wait_for(page, "() => window.__scene?.scene?.key === 'Game' && !!window.__scene.transport?.getLocalPlayer?.()", 15)
    time.sleep(0.5)
    state = page.evaluate("""() => { const sc = window.__scene; const w = sc.transport.world; const p = sc.transport.getLocalPlayer();
      return { round: w.match.round, phase: w.match.phase, elapsed: w.match.elapsed, duration: w.config.match.durationSeconds,
               rounds: w.config.match.rounds, health: p.health, maxHealth: p.maxHealth, startHealth: w.config.player.maxHealth,
               config: JSON.stringify(w.config), touch: !!document.getElementById('touch-layer') }; }""")
    return ctx, page, errors, menu, state

with sync_playwright() as p:
    br = p.chromium.launch()
    ctx, page, errors, menu, s = normal_run(br, TEST)
    check("menu shows START RUN and PLAY ONLINE", any("START RUN" in t for t in menu) and any("PLAY ONLINE" in t for t in menu), str(menu))
    check("tapping START RUN starts a normal solo run (round 1, waves)", s["round"] == 1 and s["phase"] == "waves", f"round {s['round']} {s['phase']}")
    check("normal 5-minute match (no ?fast)", s["duration"] == 300 and s["elapsed"] < 10, f"duration {s['duration']}, elapsed {s['elapsed']:.1f}")
    check("normal starting hearts", s["health"] == s["maxHealth"] == s["startHealth"], f"{s['health']}/{s['maxHealth']} (config {s['startHealth']})")
    check("touch controls active on the phone", s["touch"])
    check("no page errors", not errors, "; ".join(errors)[:200])
    ctx.close()
    # Compare the whole game config with the dev build on :5174 (the version I played on my phone).
    ctx2, page2, errors2, _, s2 = normal_run(br, DEV)
    same = s["config"] == s2["config"]
    if not same:
        a, b = json.loads(s["config"]), json.loads(s2["config"])
        diff = [k for k in set(a) | set(b) if a.get(k) != b.get(k)]
    check("game config identical to the build I played (dev :5174)", same, "" if same else f"differs in {diff}")
    ctx2.close()
    br.close()

print(f"\n{sum(results)}/{len(results)} checks passed")
