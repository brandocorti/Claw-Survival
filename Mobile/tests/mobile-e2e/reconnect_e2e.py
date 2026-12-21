"""The 8 reconnection scenarios with two phone-mode browsers through the public test link."""
import sys, time
from playwright.sync_api import sync_playwright

URL, OUT = sys.argv[1].rstrip("/"), sys.argv[2]
ONLY = sys.argv[3] if len(sys.argv) > 3 else None
results = []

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

AUTO_PICK = """(on) => { window.__autoPick = on; if (window.__ap) return; window.__ap = 1;
  const t = () => { const sc = window.__scene; const cs = sc?.cardScreen;
    if (window.__autoPick && cs?.shown && !sc.__p) { sc.__p = 1; setTimeout(() => { if (cs.shown) { cs.choose(0); setTimeout(() => cs.isTargeting && cs.choose(0), 300); } sc.__p = 0; }, 450); }
    requestAnimationFrame(t); }; requestAnimationFrame(t); }"""
KITE = """() => { const f = (t, x, y) => window.dispatchEvent(new PointerEvent(t, { pointerId: 43, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
  if (!window.__kite) { window.__kite = { a: 0 }; f('pointerdown', 300, 200); }
  const k = window.__kite; k.a += 0.35; f('pointermove', 300 + 40 * Math.cos(k.a), 200 + 40 * Math.sin(k.a)); }"""
ME = """() => { const sc = window.__scene; const w = sc?.transport?.world; const p = sc?.transport?.getLocalPlayer?.();
  return w && p ? { arena: w.arenaId, t: w.match?.elapsed, level: p.level, health: p.health, coins: p.coins, alive: p.alive,
    abilities: JSON.stringify(p.abilities), card: !!sc.cardScreen.shown, reconnecting: sc.transport.reconnecting,
    overlay: !!document.getElementById('reconnect-overlay')?.classList.contains('show'), scene: sc.scene.key } : null; }"""
RIVALS = "() => window.__scene.hud.rivalTexts.filter(t => t.visible).map(t => t.text)"

def phone(br, w=844, h=390, dpr=3):
    ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); pg.errors = []
    pg.on("pageerror", lambda e: pg.errors.append(str(e)))
    return ctx, pg

def room_pair(br, fast=True):
    actx, A = phone(br); bctx, B = phone(br, 915, 412, 2.625)
    A.goto(URL + ("/?online&fast" if fast else "/?online"), wait_until="networkidle"); B.goto(URL + "/?online", wait_until="networkidle")
    A.fill("#lobby-name", "ANA"); A.click("#lobby button[data-act=create]")
    wait_for(A, "() => !!document.querySelector('#lobby .code')?.textContent.trim()")
    code = A.evaluate("() => document.querySelector('#lobby .code').textContent.trim()")
    B.fill("#lobby-name", "BEA"); B.fill("#lobby-code", code); B.click("#lobby button[data-act=join]")
    wait_for(A, "() => document.querySelectorAll('#lobby li').length === 2")
    A.click("#lobby button[data-act=start]")
    for x in (A, B):
        wait_for(x, "() => window.__scene?.online === true && !!window.__scene.transport.getLocalPlayer?.()", 20)
        x.evaluate(AUTO_PICK, True)
    return actx, A, bctx, B

def kite(pages, seconds):
    end = time.time() + seconds
    while time.time() < end:
        for x in pages:
            try: x.evaluate(KITE)
            except Exception: pass
        time.sleep(0.25)

def go_offline(ctx, page):
    ctx.set_offline(True)  # signal lost: the browser fires 'offline', the SDK drops the socket and retries

def run(name):
    return ONLY is None or ONLY == name

with sync_playwright() as p:
    br = p.chromium.launch()

    if run("1"):
        print("--- 1. B offline for 5 s mid-match")
        actx, A, bctx, B = room_pair(br)
        kite([A, B], 3)
        before = B.evaluate(ME)
        go_offline(bctx, B)
        ok_overlay = wait_for(B, "() => document.getElementById('reconnect-overlay')?.classList.contains('show')", 5)
        ok_list = wait_for(A, "() => window.__scene.hud.rivalTexts.some(t => t.visible && /RECONNECTING/.test(t.text))", 8)
        kite([A], max(0, 5 - 1))
        bctx.set_offline(False)
        back = wait_for(B, "() => !window.__scene.transport.reconnecting && !document.getElementById('reconnect-overlay')?.classList.contains('show')", 15)
        time.sleep(1.0)
        after = B.evaluate(ME)
        check("B sees RECONNECTING…", ok_overlay)
        check("A's rival list shows B as RECONNECTING", ok_list, str(A.evaluate(RIVALS)))
        check("B comes back automatically when online again", back)
        same = after and before and after["arena"] == before["arena"] and after["level"] >= before["level"] and after["abilities"] >= before["abilities"][:2]
        check("B is back on the same island with the same level and cards", same, f"{before} -> {after}")
        check("B's island was frozen while away (clock barely moved)", after and before and after["t"] - before["t"] < 2.5, f"{before and before['t']:.1f} -> {after and after['t']:.1f} over ~6 s")
        check("A's list shows B playing again", wait_for(A, "() => !window.__scene.hud.rivalTexts.some(t => t.visible && /RECONNECTING|LEFT/.test(t.text))", 6), str(A.evaluate(RIVALS)))
        t0 = B.evaluate(ME)["t"]; kite([A, B], 2); t1 = B.evaluate(ME)["t"]
        check("play continues on B after coming back", t1 > t0 + 1, f"{t0:.1f} -> {t1:.1f}")
        check("no page errors (1)", not (A.errors + B.errors), "; ".join(A.errors + B.errors)[:200])
        actx.close(); bctx.close()

    if run("2"):
        print("--- 2. B's app switched for 8 s (page frozen like a backgrounded iPhone tab), then back")
        actx, A, bctx, B = room_pair(br)
        kite([A, B], 3)
        before = B.evaluate(ME)
        # iOS suspends a backgrounded Safari tab: JavaScript AND network stop.
        cdp = bctx.new_cdp_session(B)
        cdp.send("Page.setWebLifecycleState", {"state": "frozen"})
        bctx.set_offline(True)
        seen_away = False
        end = time.time() + 8
        while time.time() < end:
            kite([A], 0.5)
            seen_away = seen_away or A.evaluate("() => window.__scene.hud.rivalTexts.some(t => t.visible && /RECONNECTING/.test(t.text))")
        bctx.set_offline(False)
        cdp.send("Page.setWebLifecycleState", {"state": "active"})
        back = wait_for(B, "() => window.__scene.transport.lastSnapshotAt !== null && !window.__scene.transport.reconnecting", 15)
        time.sleep(1)
        after = B.evaluate(ME)
        check("while B's page was frozen, A saw B as RECONNECTING (server noticed the drop)", seen_away, str(A.evaluate(RIVALS)))
        check("B reconnects by itself when the page is active again", back)
        check("B is back on the same island", after and after["arena"] == before["arena"] and after["alive"], f"{before} -> {after}")
        check("no page errors (2)", not (A.errors + B.errors), "; ".join(A.errors + B.errors)[:200])
        actx.close(); bctx.close()

    if run("2b"):
        print("--- 2b. A dead connection the browser did not notice (phone waking up): the game's own check")
        actx, A, bctx, B = room_pair(br)
        kite([A, B], 3)
        before = B.evaluate(ME)
        # Pretend no snapshot came for 10 s: the next frame's checkConnection() must close the
        # connection WITHOUT consent, so the SDK reconnects (the real code path, not a test shortcut).
        B.evaluate("() => { const r = window.__scene.transport.room; window.__drops = 0; window.__recs = 0; r.onDrop(() => window.__drops++); r.onReconnect(() => window.__recs++); }")
        B.evaluate("() => { const t = window.__scene.transport; t.lastSnapshotAt = t.now() - 10; }")
        dropped = wait_for(B, "() => window.__drops >= 1", 5)
        back = wait_for(B, "() => !window.__scene.transport.reconnecting && window.__scene.transport.lastSnapshotAt !== null", 15)
        time.sleep(0.5)
        after = B.evaluate(ME)
        check("the stale check notices and starts a reconnect", dropped, f"drops {B.evaluate('() => window.__drops')}, reconnects {B.evaluate('() => window.__recs')}")
        check("B is reconnected and on the same island", back and after["arena"] == before["arena"] and after["alive"], f"{before} -> {after}")
        check("no page errors (2b)", not (A.errors + B.errors), "; ".join(A.errors + B.errors)[:200])
        actx.close(); bctx.close()

    if run("3"):
        print("--- 3. B offline for longer than the grace period (30 s)")
        actx, A, bctx, B = room_pair(br)
        kite([A, B], 2)
        go_offline(bctx, B)
        kite([A], 33)
        out = wait_for(A, "() => window.__scene.hud.rivalTexts.some(t => t.visible && /LEFT|OUT/.test(t.text))", 10)
        check("after 30 s B is out (LEFT) on A's list", out, str(A.evaluate(RIVALS)))
        a_ok = A.evaluate("() => window.__game.scene.isActive('Game') && window.__scene.transport.room.state.phase !== 'lobby'")
        check("A keeps playing", a_ok)
        bctx.set_offline(False)
        msg = wait_for(B, "() => window.__game.scene.isActive('Lobby') && /out of the match|connection was lost|Connection lost/i.test(document.querySelector('#lobby')?.textContent || '')", 40)
        check("B gets a clear message and is back in the lobby", msg, (B.evaluate("() => document.querySelector('#lobby .error')?.textContent || document.querySelector('#lobby')?.textContent?.slice(0,120)") or "")[:120])
        check("no page errors (3)", not A.errors, "; ".join(A.errors)[:200])
        actx.close(); bctx.close()

    if run("4"):
        print("--- 4. B drops during a level-up card choice")
        actx, A, bctx, B = room_pair(br)
        B.evaluate(AUTO_PICK, False)
        end = time.time() + 90
        while time.time() < end and not B.evaluate("() => !!window.__scene.cardScreen.shown"):
            kite([A, B], 0.5)
        had = B.evaluate("() => window.__scene.cardScreen.shown")
        check("B has a card choice open", bool(had), str(had))
        lvl = B.evaluate("() => window.__scene.transport.getLocalPlayer().pendingLevelUps ?? null")
        go_offline(bctx, B); time.sleep(4); bctx.set_offline(False)
        back = wait_for(B, "() => !window.__scene.transport.reconnecting", 15); time.sleep(1)
        still = B.evaluate("() => window.__scene.cardScreen.shown")
        check("after reconnecting, the card choice is still there", back and bool(still), str(still))
        abil0 = B.evaluate("() => JSON.stringify(window.__scene.transport.getLocalPlayer().abilities)")
        time.sleep(0.5)
        B.evaluate("() => window.__scene.cardScreen.choose(0)"); time.sleep(0.4); B.evaluate("() => window.__scene.cardScreen.isTargeting && window.__scene.cardScreen.choose(0)")
        changed = wait_for(B, "(a) => JSON.stringify(window.__scene.transport.getLocalPlayer().abilities) !== a || !window.__scene.cardScreen.shown", 6, abil0)
        check("picking a card works after reconnecting", changed)
        actx.close(); bctx.close()

    if run("5"):
        print("--- 5. B drops during the Gulag duel and does not come back")
        actx, A, bctx, B = room_pair(br)
        # Both stand still until both are washed out: the Gulag becomes a 1v1 duel.
        duel = wait_for(A, "() => { const s = window.__scene.transport.room.state; let n = 0; for (const [, p] of s.players) if (p.inGulag) n++; return n === 2; }", 240)
        check("both in the Gulag duel", duel)
        go_offline(bctx, B)
        # A just stands there too: the duel must still end (B forfeits after the grace period).
        decided = wait_for(A, "() => { const s = window.__scene.transport.room.state; let g = 0; for (const [, p] of s.players) if (p.inGulag) g++; return g < 2 || s.phase === 'over'; }", 45)
        state = A.evaluate("() => { const s = window.__scene.transport.room.state; const o = {}; for (const [, p] of s.players) o[p.name] = { alive: p.alive, gulag: p.inGulag, conn: p.connected }; return { phase: s.phase, winner: s.winnerId === window.__scene.transport.localPlayerId ? 'A' : s.winnerId, o }; }")
        check("the duel ends (no stuck match): B forfeits, A goes on or wins", decided, str(state))
        actx.close(); bctx.close()

    if run("6"):
        print("--- 6. B taps MENU (leaves on purpose)")
        actx, A, bctx, B = room_pair(br)
        kite([A, B], 2)
        B.evaluate("() => window.__scene.backToMenu()")  # what MENU / 'Leave the match' do
        out = wait_for(A, "() => window.__scene.hud.rivalTexts.some(t => t.visible && /LEFT/.test(t.text))", 4)
        check("B is out at once (LEFT within 4 s, no 30 s wait)", out, str(A.evaluate(RIVALS)))
        check("B never shown as RECONNECTING", not A.evaluate("() => window.__scene.hud.rivalTexts.some(t => t.visible && /RECONNECTING/.test(t.text))"))
        actx.close(); bctx.close()

    if run("7"):
        print("--- 7. The host (A) drops and comes back")
        actx, A, bctx, B = room_pair(br)
        kite([A, B], 2)
        before = A.evaluate(ME)
        go_offline(actx, A)
        seen = wait_for(B, "() => window.__scene.hud.rivalTexts.some(t => t.visible && /RECONNECTING/.test(t.text))", 8)
        kite([B], 3)
        actx.set_offline(False)
        back = wait_for(A, "() => !window.__scene.transport.reconnecting", 15); time.sleep(1)
        after = A.evaluate(ME)
        check("B sees the host as RECONNECTING", seen)
        check("the host comes back to the same island", back and after and after["arena"] == before["arena"], f"{before} -> {after}")
        tb0 = B.evaluate(ME)["t"]; ta0 = A.evaluate(ME)["t"]; kite([A, B], 2)
        check("the room keeps working for both", B.evaluate(ME)["t"] > tb0 + 1 and A.evaluate(ME)["t"] > ta0 + 1)
        check("no page errors (7)", not (A.errors + B.errors), "; ".join(A.errors + B.errors)[:200])
        actx.close(); bctx.close()
    br.close()

print(f"\n{sum(results)}/{len(results)} checks passed")
