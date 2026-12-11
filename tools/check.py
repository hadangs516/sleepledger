"""Load the app and the model tests in Chromium, print the readouts, and fail loudly.

Usage: python3 tools/check.py [ROOT] [PORT] [SHOT_DIR]
"""
import functools, http.server, socketserver, threading, time, sys, os
from playwright.sync_api import sync_playwright

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 0
SHOT_DIR = sys.argv[3] if len(sys.argv) > 3 else os.environ.get("SHOT_DIR", "")


def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), h) as s:
        global ACTUAL
        ACTUAL = s.server_address[1]
        s.serve_forever()


ACTUAL = PORT
threading.Thread(target=serve, daemon=True).start(); time.sleep(0.6)
PORT = ACTUAL
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1280, "height": 900})
    errs = []
    pg.on("console", lambda m: errs.append((m.type, m.text)) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    pg.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="networkidle"); pg.wait_for_timeout(1500)
    for sel in ["#balance", "#verdict", "#nowScore", "#planDebt", "#planVerdict", "#planNote", "#cafLine", "#cafVerdict"]:
        print(sel, "=>", pg.inner_text(sel).replace("\n", " "))
    print("LOW:", pg.inner_text("#lowScore"), pg.inner_text("#lowTime"), "| CLASS:", pg.inner_text("#classScore"))
    print("ERRS:", errs[:8])
    if SHOT_DIR:
        os.makedirs(SHOT_DIR, exist_ok=True)
        pg.screenshot(path=os.path.join(SHOT_DIR, "shot-top.png"))
        pg.screenshot(path=os.path.join(SHOT_DIR, "shot-full.png"), full_page=True)
    pg.goto(f"http://127.0.0.1:{PORT}/tests.html", wait_until="networkidle"); pg.wait_for_timeout(600)
    print("TESTS:", pg.inner_text("#top").replace("\n", " "))
    for line in pg.query_selector_all(".row"):
        t = line.inner_text().replace("\n", " ")
        if "FAIL" in t:
            print("   FAIL:", t)
    b.close()
