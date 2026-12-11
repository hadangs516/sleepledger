import functools, http.server, socketserver, threading, time
from playwright.sync_api import sync_playwright
ROOT="/workspace/work/p290-sleepledger"; st={"p":0}
def serve():
    h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address=True
    with socketserver.TCPServer(("127.0.0.1",0),h) as s:
        st["p"]=s.server_address[1]; s.serve_forever()
threading.Thread(target=serve,daemon=True).start(); time.sleep(0.6)
with sync_playwright() as p:
    b=p.chromium.launch()
    pg=b.new_page(viewport={"width":1200,"height":800}, device_scale_factor=1.5)
    pg.goto(f"http://127.0.0.1:{st['p']}/index.html", wait_until="networkidle"); pg.wait_for_timeout(1200)
    pg.screenshot(path="work/p290-sleepledger/docs/devpost-1-passbook.png")
    pg.evaluate("document.querySelector('#alertness').scrollIntoView({block:'start'})"); pg.wait_for_timeout(700)
    pg.evaluate("window.scrollBy(0,-60)"); pg.wait_for_timeout(500)
    pg.screenshot(path="work/p290-sleepledger/docs/devpost-2-alertness.png")
    pg.evaluate("document.querySelector('#repay').scrollIntoView({block:'start'})"); pg.wait_for_timeout(700)
    pg.evaluate("window.scrollBy(0,-60)"); pg.wait_for_timeout(500)
    pg.screenshot(path="work/p290-sleepledger/docs/devpost-3-plan.png")
    pg.evaluate("document.querySelector('#caffeine').scrollIntoView({block:'start'})"); pg.wait_for_timeout(700)
    pg.evaluate("window.scrollBy(0,-40)"); pg.wait_for_timeout(400)
    pg.screenshot(path="work/p290-sleepledger/docs/devpost-4-caffeine.png")
    print("ok")
    b.close()
