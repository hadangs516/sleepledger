import functools, http.server, socketserver, threading, time
from playwright.sync_api import sync_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); st={"p":0}
def serve():
    h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address=True
    with socketserver.TCPServer(("127.0.0.1",0),h) as s:
        st["p"]=s.server_address[1]; s.serve_forever()
threading.Thread(target=serve,daemon=True).start(); time.sleep(0.6)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1280,"height":900})
    errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{st['p']}/index.html", wait_until="networkidle"); pg.wait_for_timeout(900)
    # caffeine
    pg.click(".drinks button:nth-child(3)"); pg.wait_for_timeout(400)
    print("doses:", pg.inner_text("#doseList").replace("\n"," | "))
    print("caf:", pg.inner_text("#cafLine"))
    print("verdict:", pg.inner_text("#cafVerdict")[:120])
    # sliders
    pg.fill("#shift","90"); pg.dispatch_event("#shift","input"); pg.wait_for_timeout(300)
    print("plan after shift90:", pg.inner_text("#planDebt"), "|", pg.inner_text("#verdict")[:90])
    pg.click("[data-nap=long]"); pg.wait_for_timeout(300)
    print("plan after nap:", pg.inner_text("#planDebt"))
    # add a night
    pg.fill("#fDate","2026-12-12"); pg.fill("#fBed","23:30"); pg.fill("#fWake","07:00")
    pg.click("#entryForm button[type=submit]"); pg.wait_for_timeout(500)
    print("balance after new night:", pg.inner_text("#balance"))
    print("rows:", len(pg.query_selector_all("#ledgerBody tr")))
    pg.screenshot(path="shot-caffeine.png", clip={"x":0,"y":1280,"width":1280,"height":560})
    print("ERRS:", errs)
    b.close()
