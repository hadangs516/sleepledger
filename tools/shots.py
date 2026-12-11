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
    pg=b.new_page(viewport={"width":1280,"height":900}, device_scale_factor=2)
    pg.goto(f"http://127.0.0.1:{st['p']}/index.html", wait_until="networkidle"); pg.wait_for_timeout(1200)
    pg.screenshot(path="work/p290-sleepledger/docs/screenshot-passbook.png", full_page=True)
    pg.evaluate("document.querySelector('#alertness').scrollIntoView()"); pg.wait_for_timeout(600)
    pg.screenshot(path="work/p290-sleepledger/docs/screenshot-alertness.png", clip={"x":0,"y":0,"width":1280,"height":900})
    pg.evaluate("document.querySelector('#caffeine').scrollIntoView()"); pg.wait_for_timeout(600)
    pg.screenshot(path="work/p290-sleepledger/docs/screenshot-caffeine.png")
    m=b.new_page(viewport={"width":390,"height":844}, device_scale_factor=2, is_mobile=True)
    m.goto(f"http://127.0.0.1:{st['p']}/index.html", wait_until="networkidle"); m.wait_for_timeout(1000)
    m.screenshot(path="work/p290-sleepledger/docs/screenshot-mobile.png")
    t=b.new_page(viewport={"width":1100,"height":760}, device_scale_factor=2)
    t.goto(f"http://127.0.0.1:{st['p']}/tests.html", wait_until="networkidle"); t.wait_for_timeout(1200)
    t.screenshot(path="work/p290-sleepledger/docs/screenshot-tests.png")
    print("ok")
    b.close()
