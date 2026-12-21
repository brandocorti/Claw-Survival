"""Runs one test script with page loads that suit the slow shared link: instead of waiting for the
network to go quiet (the game now keeps downloading boss frames in the background), wait until the
page is there and the game's loading screen has gone. Usage: run_suite.py script.py args..."""
import sys, runpy
from playwright.sync_api import Page

_orig = Page.goto
def goto(self, url, **kw):
    kw["wait_until"] = "domcontentloaded"
    kw["timeout"] = max(kw.get("timeout", 0) or 0, 180000)
    resp = _orig(self, url, **kw)
    self.wait_for_function("() => !document.getElementById('boot-loading')", timeout=180000)
    return resp
Page.goto = goto

script = sys.argv[1]
sys.argv = sys.argv[1:]
runpy.run_path(script, run_name="__main__")
