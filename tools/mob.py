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
    b=p.chromium.launch(); m=b.new_page(viewport={"width":390,"height":844}, is_mobile=True, device_scale_factor=2)
    m.goto(f"http://127.0.0.1:{st['p']}/index.html", wait_until="networkidle"); m.wait_for_timeout(900)
    m.screenshot(path="work/p290-sleepledger/docs/screenshot-mobile.png")
    m.evaluate("document.querySelector('#repay').scrollIntoView()"); m.wait_for_timeout(500)
    m.screenshot(path="work/p290-sleepledger/docs/screenshot-mobile-2.png")
    print(m.evaluate("() => ({body:document.body.scrollWidth, inner:window.innerWidth})"))
    b.close()
