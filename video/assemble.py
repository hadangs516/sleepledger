"""Assemble the SleepLedger demo: webm + narration + caption bars + title/end cards."""
import json, os, subprocess, textwrap
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "video")
W, H = 1280, 800
APP_H = 720
PAPER = (242, 236, 224)
INK = (23, 25, 26)
GREEN = (15, 91, 74)
SOFT = (75, 79, 76)

FB = os.environ.get("FONT_BOLD", "Pretendard-Bold.otf")
FR = os.environ.get("FONT_REGULAR", "Pretendard-Regular.otf")
FS = os.environ.get("FONT_SEMIBOLD", "Pretendard-SemiBold.otf")

tl = json.load(open(f"{OUT}/timeline.json"))
scenes = tl["scenes"]
raw = [os.path.join(f"{OUT}/raw", f) for f in os.listdir(f"{OUT}/raw") if f.endswith(".webm")]
video = max(raw, key=os.path.getmtime)
os.makedirs(f"{OUT}/overlays", exist_ok=True)


def caption_png(text, path, idx):
    bar_h = 80
    img = Image.new("RGBA", (W, bar_h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, bar_h], fill=(23, 25, 26, 235))
    d.rectangle([0, 0, 6, bar_h], fill=GREEN + (255,))
    f = ImageFont.truetype(FS, 26)
    lines = textwrap.wrap(text, width=78)
    total = len(lines) * 32
    y = (bar_h - total) // 2 + 1
    for line in lines[:2]:
        d.text((34, y), line, font=f, fill=(242, 236, 224, 255))
        y += 32
    d.text((W - 92, bar_h - 26), f"{idx + 1:02d}", font=ImageFont.truetype(FR, 18), fill=(150, 148, 140, 255))
    img.save(path)


def title_png(path):
    img = Image.new("RGBA", (W, H), PAPER + (255,))
    d = ImageDraw.Draw(img)
    # ledger rules
    for y in range(150, H - 60, 34):
        d.line([(60, y), (W - 60, y)], fill=(232, 226, 214, 255), width=1)
    d.rectangle([60, 150, 66, H - 60], fill=(208, 222, 216, 255))
    d.text((110, 292), "SLEEPLEDGER", font=ImageFont.truetype(FB, 96), fill=GREEN + (255,))
    d.text((114, 410), "the passbook for sleep debt", font=ImageFont.truetype(FR, 34), fill=INK + (255,))
    d.text((114, 470), "GenHacks 2026  ·  Healthcare & Environmental", font=ImageFont.truetype(FS, 22), fill=SOFT + (255,))
    # stamp
    st = Image.new("RGBA", (330, 110), (0, 0, 0, 0))
    ds = ImageDraw.Draw(st)
    ds.rectangle([2, 2, 327, 107], outline=(179, 38, 30, 210), width=4)
    ds.text((34, 26), "IN DEBT", font=ImageFont.truetype(FB, 44), fill=(179, 38, 30, 210))
    st = st.rotate(-8, expand=True, resample=Image.BICUBIC)
    img.alpha_composite(st, (860, 250))
    img.save(path)


def end_png(path):
    img = Image.new("RGBA", (W, APP_H), PAPER + (252,))
    d = ImageDraw.Draw(img)
    d.text((90, 210), "Keep the books on sleep.", font=ImageFont.truetype(FB, 62), fill=INK + (255,))
    d.text((92, 300), "hadangs516.github.io/sleepledger", font=ImageFont.truetype(FS, 34), fill=GREEN + (255,))
    d.text((92, 352), "github.com/hadangs516/sleepledger  ·  MIT", font=ImageFont.truetype(FR, 24), fill=SOFT + (255,))
    d.text((92, 410), "Built by Jiyu Han, 16, Pohang, South Korea. No account, no server, no tracking.", font=ImageFont.truetype(FR, 21), fill=SOFT + (255,))
    d.text((92, 442), "AI coding assistants were used and are disclosed in the README.", font=ImageFont.truetype(FR, 21), fill=SOFT + (255,))
    d.rectangle([92, 500, 300, 506], fill=GREEN + (255,))
    img.save(path)


overlays, filters = [], []
for i, sc in enumerate(scenes):
    p = f"{OUT}/overlays/cap{i}.png"
    caption_png(sc["caption"], p, i)
    overlays.append(p)
    filters.append((p, sc["start"], sc["end"] - 0.15))

title = f"{OUT}/overlays/title.png"; title_png(title)
end = f"{OUT}/overlays/end.png"; end_png(end)
total = tl["total"]
last_end = scenes[-1]["end"]

inputs = ["-i", video]
for sc in scenes:
    inputs += ["-i", f"{OUT}/audio/{sc['id']}.mp3"]

fc = []
for i, sc in enumerate(scenes):
    ms = int(round(sc["start"] * 1000))
    fc.append(f"[{i + 1}:a]adelay={ms}|{ms},volume=1.0[a{i}]")
mix_in = "".join(f"[a{i}]" for i in range(len(scenes)))
fc.append(f"{mix_in}amix=inputs={len(scenes)}:normalize=0:dropout_transition=0,apad=pad_dur=4[aout]")

fc.append("[0:v]scale=1280:720,pad=1280:800:0:0:color=0xf2ece0[base]")
v = "[base]"
for i, (p, s, e) in enumerate(filters):
    inputs += ["-i", p]
    idx = 1 + len(scenes) + i
    fc.append(f"{v}[{idx}:v]overlay=0:720:enable='between(t,{s:.2f},{e:.2f})'[v{i}]")
    v = f"[v{i}]"

inputs += ["-i", title]
tidx = 1 + len(scenes) + len(filters)
fc.append(f"{v}[{tidx}:v]overlay=0:0:enable='lt(t,3.6)'[vt]")
v = "[vt]"

inputs += ["-i", end]
eidx = tidx + 1
fc.append(f"{v}[{eidx}:v]overlay=0:0:enable='gte(t,{last_end + 0.2:.2f})'[ve]")
v = "[ve]"
fc.append(f"{v}fade=t=out:st={total - 0.8:.2f}:d=0.8[vfade]")

out = f"{OUT}/sleepledger-demo.mp4"
cmd = ["ffmpeg", "-y"] + inputs + [
    "-filter_complex", ";".join(fc),
    "-map", "[vfade]", "-map", "[aout]",
    "-c:v", "libx264", "-crf", "19", "-preset", "medium", "-pix_fmt", "yuv420p", "-r", "30",
    "-c:a", "aac", "-b:a", "160k", "-ac", "2",
    "-t", f"{total:.2f}",
    out,
]
print(" ".join(cmd)[:400])
subprocess.run(cmd, check=True)
print("wrote", out, os.path.getsize(out))
