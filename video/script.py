import asyncio, json, edge_tts

SCENES = [
 ("s1", "Eleven at night, and there's a test on Wednesday. You've slept six hours a night all week. Most sleep apps would tell you that's bad. SleepLedger tells you what it costs — and what it takes to fix it in time.",
  "You slept six hours a night all week. Here is what that costs."),
 ("s2", "This is a passbook, not a chart. Each night is a line: bed at twelve forty-five, up at seven — six hours fifteen. Against the nine hours a teenager actually needs, that's a withdrawal. A good night doesn't refund it either: a surplus repays half. And if your bedtime drifts more than ninety minutes from your own median, the account charges interest — social jetlag, priced.",
  "Every night is a line in a passbook, not a graph."),
 ("s3", "The curve isn't a mood ring. It's a two-process sleep model: homeostatic pressure rising while you're awake, falling while you sleep, plus the circadian rhythm with its afternoon dip. School hours are shaded, so you can see the exact moment you'd be running on fumes.",
  "The curve is a two-process sleep model, not a mood ring."),
 ("s4", "Here's why I built it. You give it the night before your exam, how much earlier you can go to bed, and whether you can nap. At forty-five minutes a night, this balance takes a month — that's the honest answer most apps never give you. Two hours earlier plus a nap: nine nights.",
  "The plan tells you the truth, then what it would take."),
 ("s5", "And the thing that hides all of it: caffeine. Log an energy drink at eight, and the app shows what's still in your blood at bedtime — and the last minute you could have started it. It doesn't make you less tired. It hides the pressure that puts you to sleep.",
  "Caffeine does not remove the debt. It hides the pressure."),
 ("s6", "Everything runs on your device: no account, no server, no tracking. The models are open — twenty-two tests you can run in your browser. SleepLedger. Keep the books on sleep.",
  "No account. No server. The models are open."),
]

async def main():
    for sid, text, cap in SCENES:
        c = edge_tts.Communicate(text, "en-US-AndrewNeural", rate="+4%")
        await c.save(f"video/audio/{sid}.mp3")
        print("saved", sid)
asyncio.run(main())
json.dump([{"id": s, "caption": c} for s, t, c in SCENES], open("video/captions.json","w"), ensure_ascii=False, indent=1)
