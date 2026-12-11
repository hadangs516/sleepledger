"""Record the SleepLedger demo: a real Chromium session, driven in sync with the narration."""
import functools, http.server, socketserver, threading, time, os, json, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "video")
PORT = 8111

PADS = {"s1": 2.6, "s2": 5.6, "s3": 3.4, "s4": 6.8, "s5": 4.4, "s6": 3.6}


def dur(path):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                   "-of", "default=nw=1:nk=1", path])
    return float(out.strip())


def timeline():
    caps = {c["id"]: c["caption"] for c in json.load(open(f"{OUT}/captions.json"))}
    ids = ["s1", "s2", "s3", "s4", "s5", "s6"]
    t = 3.6
    scenes = []
    for sid in ids:
        a = dur(f"{OUT}/audio/{sid}.mp3")
        d = a + PADS[sid]
        scenes.append({"id": sid, "caption": caps[sid], "audio": a, "start": round(t, 3), "end": round(t + d, 3)})
        t += d
    json.dump({"scenes": scenes, "total": round(t + 3.0, 3)}, open(f"{OUT}/timeline.json", "w"), indent=1)
    return scenes


def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), h) as httpd:
        httpd.serve_forever()


def main():
    from playwright.sync_api import sync_playwright
    scenes = timeline()
    os.makedirs(f"{OUT}/raw", exist_ok=True)
    for f in os.listdir(f"{OUT}/raw"):
        if f.endswith(".webm"):
            os.remove(os.path.join(f"{OUT}/raw", f))
    threading.Thread(target=serve, daemon=True).start()
    time.sleep(0.7)

    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(
            viewport={"width": 1280, "height": 720},
            record_video_dir=f"{OUT}/raw",
            record_video_size={"width": 1280, "height": 720},
            timezone_id="Asia/Seoul", locale="en-US",
            device_scale_factor=1,
        )
        page = ctx.new_page()
        page.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="networkidle")
        page.wait_for_timeout(700)

        t0 = time.time()

        def wait_until(t):
            left = t - (time.time() - t0)
            if left > 0:
                page.wait_for_timeout(int(left * 1000))

        def at(offset):
            """Wait until scene start + offset is reached."""
            wait_until(cur["start"] + offset)

        def to(sel, off=70, settle=500):
            page.evaluate(
                """([sel, off]) => { const e = document.querySelector(sel);
                     const y = e.getBoundingClientRect().top + window.scrollY - off;
                     window.scrollTo({top: y, behavior: 'smooth'}); }""",
                [sel, off])
            page.wait_for_timeout(settle)

        def scroll(y, smooth=True):
            page.evaluate(f"window.scrollTo({{top:{y}, behavior:'{'smooth' if smooth else 'instant'}'}})")
            page.wait_for_timeout(450)

        def glide(x1, y1, x2, y2, steps=40, pause=0):
            page.mouse.move(x1, y1)
            page.mouse.move(x2, y2, steps=steps)
            if pause:
                page.wait_for_timeout(pause)

        for sc in scenes:
            cur = sc
            wait_until(sc["start"])
            sid = sc["id"]

            if sid == "s1":
                page.mouse.move(640, 320)
                page.wait_for_timeout(2600)
                to(".passbook", 60, 1100)
                glide(420, 240, 560, 260, 26, 800)
                to(".ledger", 120, 900)
                glide(500, 330, 760, 350, 30, 700)
                glide(760, 350, 420, 300, 26, 400)

            elif sid == "s2":
                to(".passbook", 40, 1700)
                to("#entryForm", 420, 900)
                page.fill("#fDate", "2026-12-12")
                page.wait_for_timeout(300)
                page.click("#fBed"); page.fill("#fBed", "23:00")
                page.wait_for_timeout(350)
                page.click("#fWake"); page.fill("#fWake", "08:00")
                page.wait_for_timeout(500)
                before = page.eval_on_selector_all("#ledgerBody tr", "els => els.length")
                page.click("#entryForm button[type=submit]")
                page.wait_for_timeout(900)
                after = page.eval_on_selector_all("#ledgerBody tr", "els => els.length")
                if after == before:
                    page.click("#entryForm button[type=submit]")
                    page.wait_for_timeout(800)
                to(".balance", 150, 1600)
                to(".ledger", 130, 1400)
                glide(560, 300, 700, 260, 24, 900)
                glide(700, 260, 500, 330, 24, 1200)
                to(".ledger", 240, 1000)

            elif sid == "s3":
                to("#alertness", 95, 1400)
                glide(300, 520, 980, 430, 60, 1200)
                glide(980, 430, 520, 400, 40, 1100)
                glide(560, 700, 700, 690, 20, 700)

            elif sid == "s4":
                to("#repay", 95, 3000)   # let the honest default sit on screen
                at(9.2)
                page.click("#shift")
                for _ in range(15):
                    page.keyboard.press("ArrowRight")
                    page.wait_for_timeout(60)
                page.wait_for_timeout(600)
                page.click("[data-nap='long']")
                page.wait_for_timeout(700)
                page.focus("#days")
                for _ in range(4):
                    page.keyboard.press("ArrowRight")
                    page.wait_for_timeout(70)
                page.wait_for_timeout(900)
                glide(700, 400, 820, 300, 24, 1100)
                glide(820, 300, 700, 560, 24, 700)

            elif sid == "s5":
                to("#caffeine", 95, 1200)
                page.click(".drinks button:nth-child(3)")
                page.wait_for_timeout(900)
                page.click(".drinks button:nth-child(1)")
                page.wait_for_timeout(1200)
                glide(760, 320, 900, 360, 24, 800)
                page.evaluate("window.scrollBy({top: 120, behavior:'smooth'})")
                page.wait_for_timeout(1300)
                glide(950, 520, 1120, 560, 24, 900)

            elif sid == "s6":
                page.evaluate("window.scrollTo({top: document.body.scrollHeight, behavior:'smooth'})")
                page.wait_for_timeout(1400)
                page.goto(f"http://127.0.0.1:{PORT}/tests.html", wait_until="networkidle")
                page.wait_for_timeout(1600)
                page.mouse.move(640, 240)
                page.wait_for_timeout(700)
                page.evaluate("window.scrollBy({top: 90, behavior:'smooth'})")

        wait_until(scenes[-1]["end"] + 1.0)
        page.close()
        ctx.close()
        b.close()
    print("recorded", os.listdir(f"{OUT}/raw"))


if __name__ == "__main__":
    main()
