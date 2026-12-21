"""Test C: two phone-mode browsers (A = iPhone 14, B = Pixel 7) playing online through a public tunnel link."""
import sys, time
from playwright.sync_api import sync_playwright

URL, OUT = sys.argv[1].rstrip("/"), sys.argv[2]
results = []
CURSES = ["slow", "invertControls", "fogOfWar", "drunkAim", "inputDelay", "weaponJam", "seagullSteal"]  # lasting effects (randomTeleport / extraEnemies are instant)

def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  ({detail})" if detail else ""), flush=True)

def wait_for(page, js, timeout=30, arg=None):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if (page.evaluate(js, arg) if arg is not None else page.evaluate(js)):
                return True
        except Exception:
            pass
        time.sleep(0.25)
    return False

def phone(br, w, h, dpr):
    ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    return ctx, page

AUTO_PICK = """(on) => { window.__autoPick = on; if (window.__autoPickInstalled) return; window.__autoPickInstalled = true;
  const tick = () => { const sc = window.__scene; const cs = sc?.cardScreen;
    if (window.__autoPick && cs?.shown && !sc.__pick) { sc.__pick = true;
      setTimeout(() => { if (cs.shown) { cs.choose(0); setTimeout(() => cs.isTargeting && cs.choose(0), 300); } sc.__pick = false; }, 450); }
    requestAnimationFrame(tick); }; requestAnimationFrame(tick); }"""

def create_room(page, name):
    page.fill("#lobby-name", name)
    page.click("#lobby button[data-act=create]")
    wait_for(page, "() => !!document.querySelector('#lobby .code')?.textContent.trim()", 20)
    return page.evaluate("() => document.querySelector('#lobby .code').textContent.trim()")

def lobby_names(page):
    return page.evaluate("() => [...document.querySelectorAll('#lobby li span:first-child')].map(s => s.textContent)")

with sync_playwright() as p:
    br = p.chromium.launch()
    # ---------------- Room 1: join by code, card freeze, curse, disconnect ----------------
    print("--- room 1: join by typing the code")
    actx, A = phone(br, 844, 390, 3)
    bctx, B = phone(br, 915, 412, 2.625)
    # Normal difficulty here: in ?fast two test heroes can both be washed out before any level-up,
    # and then there is no card choice or curse to test (seen in a failing run).
    A.goto(URL + "/?online", wait_until="networkidle")
    B.goto(URL + "/?online", wait_until="networkidle")
    code = create_room(A, "ANA")
    check("A creates a room and gets a 4-character code", len(code) == 4 and code.isalnum(), code)
    B.fill("#lobby-name", "BEA"); B.fill("#lobby-code", code); B.click("#lobby button[data-act=join]")
    both = wait_for(A, "() => document.querySelectorAll('#lobby li').length === 2", 20) and wait_for(B, "() => document.querySelectorAll('#lobby li').length === 2", 20)
    check("both phones see both players in the lobby", both, f"A sees {lobby_names(A)}, B sees {lobby_names(B)}")
    A.click("#lobby button[data-act=start]")
    started = all(wait_for(x, "() => window.__scene?.online === true && window.__scene.scene.isActive()", 20) for x in (A, B))
    check("host taps Start -> both games start", started)
    # Both heroes walk in slow circles (like a player dodging) so they live long enough to level up.
    KITE = """() => { const f = (t, x, y) => window.dispatchEvent(new PointerEvent(t, { pointerId: 43, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
      if (!window.__kite) { window.__kite = { a: 0 }; f('pointerdown', 300, 200); }
      const k = window.__kite; k.a += 0.35; f('pointermove', 300 + 40 * Math.cos(k.a), 200 + 40 * Math.sin(k.a)); }"""
    STOP_KITE = """() => { if (window.__kite) { window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 43, pointerType: 'touch', clientX: 300, clientY: 200, bubbles: true })); window.__kite = null; } }"""
    A.evaluate(AUTO_PICK, False); B.evaluate(AUTO_PICK, False)
    shown_js = "() => !!window.__scene.cardScreen.shown"
    X = Y = None
    end = time.time() + 90
    while time.time() < end and X is None:
        for me, other in ((A, B), (B, A)):
            if me.evaluate(shown_js):
                X, Y = me, other; break
            try: me.evaluate(KITE)
            except Exception: pass
        time.sleep(0.25)
    for x in (A, B): x.evaluate(STOP_KITE)
    if X:
        nx, ny = ("A", "B") if X is A else ("B", "A")
        Y.evaluate(AUTO_PICK, True)
        x0 = X.evaluate("() => window.__scene.transport.world.match.elapsed"); y0 = Y.evaluate("() => window.__scene.transport.world.match.elapsed")
        time.sleep(3)
        x1 = X.evaluate("() => window.__scene.transport.world.match.elapsed"); y1 = Y.evaluate("() => window.__scene.transport.world.match.elapsed")
        check(f"{nx}'s card choice freezes only {nx}'s island", abs(x1 - x0) < 0.05 and y1 - y0 > 1.0, f"{nx} {x0:.1f}->{x1:.1f}, {ny} {y0:.1f}->{y1:.1f}")
        # Curse: whichever phone is offered a lasting curse while the other is alive on their island sends it.
        Y.evaluate(AUTO_PICK, False)
        ON_ISLAND = "() => { const w = window.__scene.transport.world; const p = window.__scene.transport.getLocalPlayer(); return !!(w?.arenaId?.startsWith('island') && p?.alive); }"
        sent = None; sender = target = None
        end_wait = time.time() + 150
        while time.time() < end_wait and not sent:
            for me, other, nm, no in ((A, B, "A", "B"), (B, A, "B", "A")):
                if not me.evaluate(shown_js):
                    try: me.evaluate(KITE)
                    except Exception: pass
                    continue
                me.evaluate(STOP_KITE); time.sleep(0.5)
                shown = me.evaluate("() => window.__scene.cardScreen.shown") or []
                idx = next((i for i, c in enumerate(shown) if c in CURSES), None)
                if idx is not None and other.evaluate(ON_ISLAND):
                    sent, sender, target = shown[idx], nm, other
                    me.evaluate(f"() => window.__scene.cardScreen.choose({idx})"); time.sleep(0.5)
                    me.evaluate("() => window.__scene.cardScreen.choose(0)")  # the only rival
                    break
                me.evaluate("() => window.__scene.cardScreen.choose(0)"); time.sleep(0.5)
            time.sleep(0.25)
        for x in (A, B): x.evaluate(STOP_KITE)
        got = sent and wait_for(target, "(id) => window.__scene.transport.getLocalPlayer()?.effects?.some(e => e.id === id && e.kind === 'debuff')", 8, sent)
        check("a curse sent from one phone lands on the other's island", got, f"{sender} sent {sent}")
        for x in (A, B): x.evaluate(AUTO_PICK, True)
    else:
        check("a card choice freezes only that player's island", False, "nobody levelled up in 90 s")
        check("a curse lands on the other island", False, "no card offer")
    A.evaluate(AUTO_PICK, True)
    # Disconnect: close B; A keeps playing.
    time.sleep(1)
    bctx.close()
    w0 = A.evaluate("() => ({ arena: window.__scene.transport.world.arenaId, t: window.__scene.transport.world.match.elapsed })")
    time.sleep(5)
    w1 = A.evaluate("() => ({ arena: window.__scene.transport.world.arenaId, t: window.__scene.transport.world.match.elapsed })")
    still = A.evaluate("() => window.__game.scene.isActive('Game') && window.__scene.transport.room.state.phase !== 'over'")
    # On the island its clock runs; the Gulag has no round clock (always 0) but is still playing.
    going = w1["arena"] != w0["arena"] or w1["arena"] == "gulag" or w1["t"] > w0["t"] + 2
    DIAG = "() => { const sc = window.__scene; const tr = sc.transport; const p = tr.getLocalPlayer(); return { card: sc.cardScreen?.shown ? sc.cardScreen.shown : false, targeting: !!sc.cardScreen?.isTargeting, shop: !!sc.shopPanel?.isOpen, pause: !!sc.pauseMenu?.isOpen, phase: tr.room?.state?.phase, tick: tr.lastOwnTick, alive: p?.alive, rec: tr.reconnecting, intro: !!sc.bossIntro?.isPlaying, end: sc.hud?.endKind }; }"
    if not going: print("   A when its clock stopped:", A.evaluate(DIAG)); time.sleep(3); print("   A 3 s later:", A.evaluate(DIAG))
    check("B closes the app -> A keeps playing (not kicked, own arena keeps running)", still and going, f"{w0} -> {w1}")
    rec = wait_for(A, "() => window.__scene.hud.rivalTexts.some(t => t.visible && /RECONNECTING/.test(t.text))", 10)
    check("closing the app counts as a drop: A sees B as RECONNECTING first", rec, str(A.evaluate("() => window.__scene.hud.rivalTexts.map(t => t.text)")))
    status = wait_for(A, "() => window.__scene.hud.rivalTexts.some(t => t.visible && /LEFT|OUT/.test(t.text))", 40)
    check("B never comes back: LEFT after the 30 s grace period", status, str(A.evaluate("() => window.__scene.hud.rivalTexts.map(t => t.text)")))
    gone = A.evaluate("() => { const s = window.__scene.transport.room.state; for (const [id, pl] of s.players) if (id !== window.__scene.transport.localPlayerId) return { connected: pl.connected, alive: pl.alive }; }")
    print("   B's state on the server right after closing:", gone, "(no reconnect grace: leaving counts as out)")
    A.evaluate("() => window.__scene.backToMenu()")
    wait_for(A, "() => window.__game.scene.isActive('Lobby')", 10)

    # ---------------- Room 2: join by link, full match to the end ----------------
    print("--- room 2: join with the ?room=CODE link, play to the end")
    A.goto(URL + "/?online&fast", wait_until="networkidle")  # room 2 plays a whole match: fast
    code2 = create_room(A, "ANA")
    bctx, B = phone(br, 915, 412, 2.625)
    B.goto(URL + f"/?online&room={code2}", wait_until="networkidle")
    prefilled = B.evaluate("() => document.querySelector('#lobby-code')?.value")
    check("the ?room=CODE link fills in the code", prefilled == code2, f"{prefilled} vs {code2}")
    B.fill("#lobby-name", "BEA"); B.click("#lobby button[data-act=join]")
    check("B joins by link; both in the lobby", wait_for(A, "() => document.querySelectorAll('#lobby li').length === 2", 20))
    A.click("#lobby button[data-act=start]")
    all(wait_for(x, "() => window.__scene?.online === true && window.__scene.scene.isActive()", 20) for x in (A, B))
    A.evaluate(AUTO_PICK, True); B.evaluate(AUTO_PICK, True)
    STEER = """() => { const sc = window.__scene; const w = sc.transport.world; const me = sc.transport.getLocalPlayer();
      const other = w?.players?.find(p => p.id !== sc.transport.localPlayerId && p.alive);
      const fire = (t, x, y) => window.dispatchEvent(new PointerEvent(t, { pointerId: 42, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
      if (w?.arenaId === 'gulag' && me?.alive && other) {
        const d = Math.hypot(other.x - me.x, other.y - me.y) || 1;
        if (!window.__steering) { fire('pointerdown', 300, 200); window.__steering = true; }
        fire('pointermove', 300 + 40 * (other.x - me.x) / d, 200 + 40 * (other.y - me.y) / d);
      } else if (window.__steering) { fire('pointerup', 300, 200); window.__steering = false; } }"""
    seen = {"gulag": False, "watching": [], "deadButtons": set(), "watchButtons": set()}
    end = time.time() + 420
    labels = "() => { const r = window.__scene?.hud?.buttons; return r ? r.objects.filter((o, i) => i % 2).map(t => t.text) : []; }"
    while time.time() < end:
        over = 0
        for x in (A, B):
            st = x.evaluate("""() => { const sc = window.__scene; const s = sc.transport.room.state; const me = s.players.get(sc.transport.localPlayerId);
              return { kind: sc.hud.endKind, phase: s.phase, gulag: !!me?.inGulag }; }""")
            seen["gulag"] |= st["gulag"]
            b = tuple(x.evaluate(labels))
            if st["kind"] == "dead": seen["deadButtons"].add(b)
            if st["kind"] == "watching": seen["watching"].append(1); seen["watchButtons"].add(b)
            if st["kind"] == "over": over += 1
            try: x.evaluate(STEER)
            except Exception: pass
        if over == 2:
            break
        time.sleep(0.5)
    check("first death -> the Gulag", seen["gulag"])
    if seen["deadButtons"]:
        check("washed out -> only a MENU button (no PRESS R)", seen["deadButtons"] <= {("MENU",)}, str(seen["deadButtons"]))
    else:
        print("   (the Gulag duel decided the 2-player match at once: no 'washed out' stage to see; covered by the bots test)")
    if seen["watching"]:
        check("spectating with one player left -> MENU only, no arrows", seen["watchButtons"] <= {("MENU",)}, str(seen["watchButtons"]))
    else:
        print("   (nobody spectated this match: both runs ended close together)")
    heads = [x.evaluate("() => (window.__scene.hud.endScreen || [])[1]?.text") for x in (A, B)]
    check("match over -> the winner screen on BOTH phones", all(heads) and over == 2, str(heads))
    check("winner screen has a MENU button on both", all(x.evaluate(labels) == ["MENU"] for x in (A, B)))

    # ---------------- Room 3: after a match, new room without reloading ----------------
    print("--- room 3: new room after the match, no reload")
    time.sleep(0.6)
    for x in (A, B):
        pos = x.evaluate("""() => { const sc = window.__scene; const row = sc.hud.buttons; const c = document.querySelector('#game canvas').getBoundingClientRect();
          const z = c.width / 480; const r = row.objects[0]; return { x: c.left + r.x * z, y: c.top + r.y * z }; }""")
        x.touchscreen.tap(pos["x"], pos["y"])
    back = all(wait_for(x, "() => window.__game.scene.isActive('Lobby')", 10) for x in (A, B))
    check("both tap MENU -> back to the online lobby", back)
    code3 = create_room(A, "ANA")
    B.fill("#lobby-name", "BEA"); B.fill("#lobby-code", code3); B.click("#lobby button[data-act=join]")
    check("new room created and joined without reloading", wait_for(B, "() => document.querySelectorAll('#lobby li').length === 2", 20), code3)
    errs = A.errors + B.errors
    check("no page errors on either phone", not errs, "; ".join(errs)[:300])
    br.close()

print(f"\n{sum(results)}/{len(results)} checks passed")
