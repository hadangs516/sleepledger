# SleepLedger — the passbook for sleep debt

**A sleep tracker that stops pretending a Saturday lie-in pays back a school week.**

Live app: **https://hadangs516.github.io/sleepledger/** · Model tests: **/tests.html** · Demo (1:58): **https://youtu.be/cpRLEp9uL-s**

SleepLedger treats sleep like a bank account. Every night is a deposit or a withdrawal
against the sleep you actually need; the running balance is your sleep debt, late bedtimes
accrue *interest*, and the app tells you the shortest honest route back to zero before a
date you choose — plus the alertness curve you will actually be running on.

![SleepLedger passbook](docs/screenshot-passbook.png)

---

## The problem

Teenagers do not fail to sleep because nobody told them to. They fail because the feedback
loop is invisible and delayed:

* **A night's cost is not felt the next morning, it is felt three mornings later.** Sleep debt
  is cumulative, and the body hides it with caffeine and adrenaline.
* **Students believe in the weekend refund.** Recovery sleep repays *partially* — one long
  lie-in returns roughly half of a weekday shortfall, and it does not restore the circadian
  rhythm that late nights push back.
* **Caffeine is treated as energy, not as a drug with a 5-hour half-life.** A 20:00 energy
  drink still has ~75 mg in the blood at 01:00, right when the brain needs the pressure signal
  to fall asleep.
* **Existing trackers report the past.** They graph last week and stop. Almost none answer the
  only question a student has at 23:40: *"if I go to bed now, what will tomorrow 09:00 feel like,
  and when does this balance actually clear?"*

SleepLedger answers that question with three small, inspectable models instead of a black box.

## What it does

| Section | What you get |
| --- | --- |
| **Sleep passbook** | Nightly entries as a bank ledger: bed, wake, hours slept, deposit/withdrawal, running balance. A shortfall is withdrawn in full; a surplus repays only **half**; a bedtime that drifts more than 90 min from your median charges **interest**. |
| **Alertness forecast** | A 24-hour alertness curve from the two-process model (homeostatic *Process S* + circadian *Process C*), with school hours shaded, the current moment marked, and the lowest waking point of the next day. |
| **Repayment plan** | Pick the night of your exam, how much earlier you can go to bed, and whether you can nap. The app projects the balance at the deadline, tells you how many nights the pace really takes, and what it would cost to clear it in the time you have. |
| **Caffeine curfew** | Log drinks (mg per serving). A one-compartment first-order model (t½ = 5 h, 30 min absorption lag) shows what is still on board at bedtime and the latest minute you can start a 150 mg coffee and still be under the 50 mg line. |

Everything is computed **on the device**. There is no account, no server, no analytics, and no
network call after the first load; the app is installable as a PWA and works offline.

![Alertness and repayment](docs/screenshot-alertness.png)

## The models (and their limits)

**1. Ledger.** `balance += (need − slept)` for a shortfall; for a surplus, `balance −= min(balance, surplus/2)`.
The ½ factor encodes partial recovery (recovery sleep restores performance faster than it
restores the debt itself). Interest: bedtime drift `d` beyond 90 min from the 7-night median
bedtime adds `min(60, (d−90)/60 × 15)` minutes — social jetlag, priced.

**2. Alertness.** Borbély's two-process model, integrated in 5-minute steps over the previous
two days: Process S rises toward 1 while awake (τ = 18.2 h) and decays while asleep (τ = 4.2 h);
Process C is a two-harmonic circadian curve with an afternoon dip. Alertness is a weighted sum,
stretched onto a 0–100 dial and reduced up to 12% by outstanding debt. This is a *planning
estimate*, not a clinical instrument, and the app says so in the footer.

**3. Caffeine.** One compartment, absorption lag 30 min, half-life 5 h; caffeine attenuates the
felt sleep pressure by `exp(−mg/180)`. The curfew answers "latest start time such that < 50 mg
remains at bedtime".

**Why not an LLM?** None of this needs one, and a model you cannot inspect cannot be trusted with
a decision about your body. The whole point is that a student can read the formula, change the
assumption, and see the answer move.

## Honesty notes

* The ledger's ½ repayment and the 90-minute drift threshold are *choices*, visible in
  `js/model.js`, not laws of nature. The README says so, and so does the UI.
* Default need is 8 h with a slider to 10 h; the sidebar says teenagers are usually advised 8–10 h
  and points at the slider, rather than deciding for you.
* Tested on the sample week that ships with the app, not on real users. No claims about sleep
  outcomes are made anywhere in the product.

## Built with

* Vanilla JavaScript (ES modules), hand-written SVG charts, one CSS file. No framework, no build
  step, no dependencies at runtime.
* `js/model.js` is pure functions so it can be tested in the browser: open **`/tests.html`** —
  25 assertions covering time math, ledger rules (including bedtimes that straddle midnight),
  repayment, the caffeine curve, the circadian phase and the plan engine.
* Fonts are self-hosted (Inter variable + VT323) so the page renders identically offline.
* Service worker + web manifest for offline install.

### AI use (disclosed)

Built by **한지유 (Jiyu Han)**, a 16-year-old high-school student in Pohang, South Korea.
AI coding assistants (OpenAI Codex-style coding agents and Anthropic Claude) were used to
pair-program the CSS, the SVG chart scaffolding and this README's editing. The demo video's
narration is synthesized speech (the `edge-tts` Microsoft neural voice `en-US-AndrewNeural`),
scripted by the author and generated, not recorded by a human; the on-screen session it shows
is a real recorded browser session. The product decisions — the passbook metaphor, the
½-repayment rule, what to *refuse* to show, the "honest route" framing of the repayment plan —
are the author's. Judges who want to check that the model is real can open `js/model.js` and
`tests.html`; every number on screen is reproducible from those two files.

## Run it

```bash
python3 -m http.server 8000   # any static server; ES modules need http(s)
# open http://localhost:8000
```

## License

MIT — see `LICENSE`.
