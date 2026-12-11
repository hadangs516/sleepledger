import functools, http.server, socketserver, threading, time
from playwright.sync_api import sync_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT=0
state={"p":0}
def serve():
    h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address=True
    with socketserver.TCPServer(("127.0.0.1",PORT),h) as s:
        state["p"]=s.server_address[1]; s.serve_forever()
threading.Thread(target=serve,daemon=True).start(); time.sleep(0.6)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page()
    pg.goto(f"http://127.0.0.1:{state['p']}/index.html", wait_until="networkidle"); pg.wait_for_timeout(1200)
    print(pg.evaluate("""() => ({
      vt: document.fonts.check('92px VT323'),
      inter: document.fonts.check('16px Inter'),
      bal: getComputedStyle(document.querySelector('#balance')).fontFamily,
      loaded: [...document.fonts].map(f=>f.family+':'+f.status).slice(0,6)
    })"""))
    b.close()
