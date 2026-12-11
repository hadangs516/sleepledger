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
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1280,"height":720})
    errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{st['p']}/index.html", wait_until="networkidle"); pg.wait_for_timeout(800)
    pg.evaluate("window.scrollTo({top:520,behavior:'instant'})"); pg.wait_for_timeout(600)
    pg.fill("#fDate","2026-12-12"); pg.click("#fBed"); pg.fill("#fBed","23:00"); pg.click("#fWake"); pg.fill("#fWake","08:00")
    print("values:", pg.input_value("#fDate"), pg.input_value("#fBed"), pg.input_value("#fWake"))
    pg.click("#entryForm button[type=submit]"); pg.wait_for_timeout(800)
    print("first row:", pg.inner_text("#ledgerBody tr:first-child"))
    print("balance:", pg.inner_text("#balance"))
    print("errs:", errs)
    b.close()
