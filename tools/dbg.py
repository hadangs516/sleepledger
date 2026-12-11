import functools, http.server, socketserver, threading, time
from playwright.sync_api import sync_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT=8094
def serve():
    h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address=True
    with socketserver.TCPServer(("127.0.0.1",PORT),h) as s: s.serve_forever()
threading.Thread(target=serve,daemon=True).start(); time.sleep(0.6)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page()
    pg.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="networkidle"); pg.wait_for_timeout(800)
    out=pg.evaluate("""async () => {
      const m = await import('./js/model.js');
      const st = JSON.parse(localStorage.getItem('sleepledger.v1'));
      const led = m.buildLedger(st.entries, st.need);
      const w = m.windowsFor(st.entries, new Date().toISOString().slice(0,10), 3);
      const res = {debt: led.debt, need: st.need, entries: st.entries.length, windows: w.slice(-4)};
      res.samples = [7,9,12,15,18,21,23].map(h => [h, Math.round(m.alertnessAt(h*60, w, {debtMin: led.debt}))]);
      res.sNone = [7,9,15,21].map(h => [h, Math.round(m.alertnessAt(h*60, [], {debtMin: led.debt}))]);
      res.sNoDebt = [9,15,21].map(h => [h, Math.round(m.alertnessAt(h*60, w, {debtMin: 0}))]);
      res.processS = [7,9,12,15,21].map(h => [h, +m.processS(h*60, w).toFixed(2)]);
      return res;
    }""")
    print(out)
    b.close()
