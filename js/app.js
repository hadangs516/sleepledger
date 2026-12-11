import {
  DEFAULT_NEED_MIN, DAY, parseTime, toTime, fmtDur, fmtClock, sleepMinutes,
  buildLedger, needForAge, alertnessAt, windowsFor, lowestPoint, dayIndex,
  caffeineLoad, caffeineCurfew, planRepayment, DRINKS, circadian,
} from "./model.js";

const KEY = "sleepledger.v1";
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else n.setAttribute(k, v);
  }
  for (const c of kids) if (c != null) n.append(c);
  return n;
};

/* ---------- state ---------- */

const todayISO = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

function sampleState() {
  // A believable exam week: late nights, one Saturday lie-in, still behind.
  const plan = [
    [40, 420],   // 00:40 → 07:00
    [50, 420],   // 00:50 → 07:00
    [70, 420],   // 01:10 → 07:00
    [90, 420],   // 01:30 → 07:00  (cram night)
    [190, 570],  // 03:10 → 09:30  (Saturday — the drift that costs interest)
    [60, 480],   // 01:00 → 08:00  (Sunday)
    [45, 420],   // 00:45 → 07:00
  ];
  const entries = plan.map(([bed, wake], i) => {
    const d = new Date();
    d.setDate(d.getDate() - (plan.length - 1 - i));
    return { date: todayISO(d), bed, wake };
  });
  return { need: 480, entries, doses: [], nap: "none", days: 5, shift: 45 };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return sampleState();
    const s = JSON.parse(raw);
    if (!Array.isArray(s.entries)) return sampleState();
    return { ...sampleState(), ...s };
  } catch {
    return sampleState();
  }
}
let state = load();
save();

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
}

/* ---------- derived ---------- */

function ledger() {
  return buildLedger(state.entries, state.need);
}

function windows(day0) {
  const w = windowsFor(state.entries, day0, 3);
  // the app cannot know tonight's bedtime, so it plans with your median bedtime
  const { medianBed } = ledger();
  if (medianBed != null) {
    const start = medianBed >= 12 * 60 ? medianBed : DAY + medianBed;
    w.push({ start, end: start + state.need });
  }
  return w;
}

function nowAbs(day0) {
  const n = new Date();
  const idx = dayIndex(todayISO(n), day0);
  return idx * DAY + n.getHours() * 60 + n.getMinutes();
}

function alertOpts(extra = {}) {
  const { debt } = ledger();
  return { debtMin: debt, doses: state.doses, ...extra };
}

/* ---------- render: passbook ---------- */

function renderPassbook() {
  const { rows, debt, medianBed } = ledger();
  const last = rows[rows.length - 1];
  const interest = rows.reduce((a, r) => a + r.interest, 0);

  const fig = $("#balance");
  fig.textContent = fmtClock(-debt) + " ";
  fig.append(el("sup", { text: "h : m" }));
  fig.classList.toggle("negative", debt > 0);

  $("#interest").textContent = "+" + fmtClock(interest);
  $("#nights").textContent = String(rows.length);
  $("#needOut").textContent = fmtClock(state.need);

  const stamp = $("#stamp");
  stamp.textContent = debt <= 0 ? "흑자" : debt > 6 * 60 ? "심적자" : "적자";
  stamp.classList.toggle("zero", debt <= 0);

  const d = new Date();
  $("#pbNo").textContent = "no. " + todayISO(d).slice(0, 7);

  // verdict: the shortest honest route back
  const v = $("#verdict");
  v.innerHTML = "";
  if (!rows.length) {
    v.textContent = "Add one night to open the account.";
  } else {
    const perNight = Math.round(state.shift * 0.5 * state.days);
    let nightsToClear = null;
    const nightsFor = (shiftMin, nap) => {
      for (let n = 1; n <= 120; n++) {
        if (planRepayment({ debtMin: debt, days: n, shiftMin, nap, needMin: state.need }).finalDebt === 0) return n;
      }
      return null;
    };
    if (debt > 0) nightsToClear = nightsFor(state.shift, state.nap);
    const bits = [];
    if (debt <= 0) bits.push("In credit. A late night costs less than it used to.");
    else {
      bits.push(`At <b>${state.shift} min</b> earlier a night, this clears in <b>${nightsToClear ?? "over 120"}</b> nights.`);
      if (nightsToClear && nightsToClear > state.days)
        bits.push(`Your deadline is ${state.days} nights away — that pace still leaves ${fmtClock(-Math.max(0, debt - perNight))} on the books.`);
      const fastest = nightsFor(120, "long");
      if (fastest) bits.push(`Two hours earlier plus a 90-minute nap does it in <b>${fastest}</b>.`);
    }
    if (rows.length >= 3 && medianBed != null) {
      let drift = rows[rows.length - 1].bed - medianBed;
      if (drift > DAY / 2) drift -= DAY;
      if (drift < -DAY / 2) drift += DAY;
      if (Math.abs(drift) >= 30) {
        const line = `Last night you went to bed ${Math.abs(Math.round(drift))} min ${drift > 0 ? "later" : "earlier"} than your median.`;
        bits.push(Math.abs(drift) > 90 ? `${line} That is past 90 min, so the ledger charged interest for the drift.` : line);
      }
    }
    v.innerHTML = bits.join(" ");
  }

  const body = $("#ledgerBody");
  body.innerHTML = "";
  const shown = rows.slice(-10).reverse();
  for (const r of shown) {
    const out = r.change < 0;
    const tr = el("tr", { class: out ? "out" : "in" });
    tr.append(
      el("td", { text: r.date.slice(5).replace("-", "/") }),
      el("td", { class: "num", text: toTime(r.bed) }),
      el("td", { class: "num", text: toTime(r.wake) }),
      el("td", { class: "num", text: fmtClock(r.sleep) }),
      el("td", { class: "num " + (out ? "short" : "over"), text: fmtDur(r.change, { sign: true }) }),
      el("td", { class: "num", text: fmtClock(-r.debtAfter) }),
    );
    const rm = el("button", { class: "ghost", type: "button", "aria-label": "Remove night " + r.date, text: "×" });
    rm.addEventListener("click", () => {
      state.entries = state.entries.filter((e) => e.date !== r.date);
      save(); renderAll();
    });
    const td = el("td", {});
    if (r.interest > 0) {
      td.append(el("span", { class: "tag jet", text: "interest " + r.interest + "m" }), document.createTextNode(" "));
    }
    td.append(rm);
    tr.append(td);
    body.append(tr);
  }
  if (!shown.length) {
    const tr = el("tr");
    tr.append(el("td", { colspan: "7", text: "No nights recorded yet." }));
    body.append(tr);
  }
}

/* ---------- render: alertness chart ---------- */

const NS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs = {}) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}

function renderAlert() {
  const svg = $("#alertChart");
  svg.innerHTML = "";
  const W = 900, H = 320, L = 46, R = 18, T = 16, B = 36;
  const day0 = todayISO();
  const startH = 6; // window runs 06:00 today → 06:00 tomorrow
  const x = (min) => L + ((min - startH * 60) / DAY) * (W - L - R);
  const y = (v) => T + (1 - v / 100) * (H - T - B);

  // night + school bands
  const band = (a, b, fill, label) => {
    let s = a, e = b;
    while (s < startH * 60) { s += DAY; e += DAY; }
    const g = svgEl("rect", { x: x(s), y: T, width: x(e) - x(s), height: H - T - B, fill });
    svg.append(g);
    if (label) {
      const t = svgEl("text", { x: x(s) + 6, y: T + 13, class: "bandlabel", fill: "rgba(23,25,26,.5)", "font-size": "10.5", "letter-spacing": ".12em" });
      t.textContent = label; svg.append(t);
    }
  };
  band(0, 7 * 60, "rgba(23,25,26,.06)", "SLEEP WINDOW");
  band(22 * 60, DAY, "rgba(23,25,26,.06)", "");
  band(8 * 60 + 30, 16 * 60, "rgba(15,91,74,.07)", "CLASS 08:30–16:00");

  // grid
  for (const v of [25, 50, 75]) {
    svg.append(svgEl("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: "rgba(23,25,26,.16)", "stroke-dasharray": "2 4" }));
    const t = svgEl("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end", "font-size": "11", fill: "rgba(23,25,26,.55)" });
    t.textContent = v; svg.append(t);
  }
  for (let h = startH; h <= startH + 24; h += 3) {
    const m = h * 60;
    svg.append(svgEl("line", { x1: x(m), x2: x(m), y1: T, y2: H - B, stroke: "rgba(23,25,26,.13)" }));
    const t = svgEl("text", { x: x(m), y: H - 14, "text-anchor": "middle", "font-size": "11", fill: "rgba(23,25,26,.55)" });
    t.textContent = toTime(m); svg.append(t);
  }

  const w = windows(day0);
  const opt = alertOpts();
  const base = dayIndex(day0, day0) * DAY;
  let d = "";
  const pts = [];
  for (let m = startH * 60; m <= startH * 60 + DAY; m += 10) {
    const v = alertnessAt(base + m, w, opt);
    pts.push([m, v]);
    d += (d ? "L" : "M") + x(m).toFixed(1) + " " + y(v).toFixed(1);
  }
  const area = d + `L${x(startH * 60 + DAY)} ${y(0)}L${x(startH * 60)} ${y(0)}Z`;
  const defs = svgEl("defs");
  defs.innerHTML = `<linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0f5b4a" stop-opacity=".28"/>
      <stop offset="100%" stop-color="#0f5b4a" stop-opacity="0"/></linearGradient>`;
  svg.append(defs);
  svg.append(svgEl("path", { d: area, fill: "url(#g1)" }));
  svg.append(svgEl("path", { d, fill: "none", stroke: "#0f5b4a", "stroke-width": "2.4", "stroke-linejoin": "round" }));

  // now marker
  const n = new Date();
  const nowMin = startH * 60 + ((n.getHours() - startH + 24) % 24) * 60 + n.getMinutes();
  svg.append(svgEl("line", { x1: x(nowMin), x2: x(nowMin), y1: T, y2: H - B, stroke: "#b3261e", "stroke-width": "1.5", "stroke-dasharray": "5 4" }));
  const nowLabel = svgEl("text", { x: x(nowMin) + 5, y: T + 12, "font-size": "11", fill: "#b3261e", "letter-spacing": ".08em" });
  nowLabel.textContent = "NOW " + toTime(nowMin); svg.append(nowLabel);

  // lowest point
  // lowest point while awake — sleeping through a dip does not count as a low
  const asleep = (t) => w.some((x) => t >= x.start && t < x.end);
  const low = (() => {
    let best = { t: base + nowMin, v: 101 };
    for (let t = base + nowMin; t <= base + startH * 60 + DAY; t += 10) {
      if (asleep(t)) continue;
      const v = alertnessAt(t, w, opt);
      if (v < best.v) best = { t, v };
    }
    return best;
  })();
  const lm = low.t - base;
  svg.append(svgEl("circle", { cx: x(lm), cy: y(low.v), r: 5, fill: "#c07a12", stroke: "#fbf7ee", "stroke-width": "2" }));
  const lt = svgEl("text", { x: x(lm) + 9, y: y(low.v) - 8, "font-size": "11.5", fill: "#8a5606" });
  lt.textContent = `low ${toTime(lm)} · ${Math.round(low.v)}`; svg.append(lt);

  // readouts
  const nowV = alertnessAt(base + nowMin, w, opt);
  $("#nowScore").textContent = Math.round(nowV);
  $("#nowWord").textContent = nowV > 75 ? "clear-headed" : nowV > 60 ? "workable" : nowV > 45 ? "foggy" : "running on empty";
  $("#lowScore").textContent = Math.round(low.v);
  $("#lowTime").textContent = "at " + toTime(lm);
  let sum = 0, c = 0;
  for (let m = 8 * 60 + 30; m <= 16 * 60; m += 15) { sum += alertnessAt(base + m, w, opt); c++; }
  $("#classScore").textContent = Math.round(sum / c);
}

/* ---------- render: plan ---------- */

function renderPlan() {
  const { debt } = ledger();
  $("#needVal").textContent = fmtDur(state.need, { sign: false }).replace("h", "h ").trim();
  $("#daysVal").textContent = state.days;
  $("#shiftVal").textContent = state.shift + "m";
  $("#need").value = state.need;
  $("#days").value = state.days;
  $("#shift").value = state.shift;
  document.querySelectorAll("[data-nap]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.nap === state.nap)));

    const plan = planRepayment({ debtMin: debt, days: state.days, shiftMin: state.shift, nap: state.nap, needMin: state.need });
  $("#planDebt").textContent = fmtClock(-plan.finalDebt);

  const rows = $("#planRows");
  rows.innerHTML = "";
  for (const r of plan.rows) {
    const tr = el("tr");
    tr.append(el("td", { text: "Night " + r.night }),
      el("td", { text: r.repayMin ? "+" + fmtClock(r.repayMin) : "—" }),
      el("td", { text: fmtClock(-r.debtAfter) }));
    rows.append(tr);
  }

  const v = $("#planVerdict");
  if (plan.finalDebt === 0) {
    v.textContent = "Cleared. Keep the final night at this bedtime for two more days so the balance does not reopen.";
  } else {
    const need = Math.ceil((plan.finalDebt / state.days) * 2);
    let nightsAtPace = null;
    for (let n = 1; n <= 120; n++) {
      if (planRepayment({ debtMin: debt, days: n, shiftMin: state.shift, nap: state.nap, needMin: state.need }).finalDebt === 0) { nightsAtPace = n; break; }
    }
    v.innerHTML = `This leaves <b>${fmtClock(-plan.finalDebt)}</b> on the books, and the pace would finish on night <b>${nightsAtPace ?? "120+"}</b>. To clear it in ${state.days} nights you would need <b>${need} min</b> more sleep a night than this plan — the honest fallback is two long recovery nights, not one heroic one.`;
  }

  // paint the filled part of each slider
  document.querySelectorAll('input[type="range"]').forEach((r) => {
    const pct = ((Number(r.value) - Number(r.min)) / (Number(r.max) - Number(r.min))) * 100;
    r.style.background = `linear-gradient(to right, var(--green) 0 ${pct}%, rgba(23,25,26,.14) ${pct}% 100%)`;
  });

  // projected alertness on the deadline morning
  const w = windows(todayISO());
  const base = 0;
  const examScore = Math.round(alertnessAt(9 * 60, w, { debtMin: plan.finalDebt, doses: [] }));
  $("#planNote").textContent = `Projected alertness at 09:00 on the final morning: ${examScore}/100 (debt ${fmtClock(-plan.finalDebt)}). Caffeine is excluded here on purpose.`;
}

/* ---------- render: caffeine ---------- */

function renderCaffeine() {
  const box = $("#drinkButtons");
  box.innerHTML = "";
  for (const d of DRINKS) {
    const b = el("button", { type: "button" });
    b.append(document.createTextNode(d.label));
    b.append(el("b", { text: d.mg + "mg" }));
    b.addEventListener("click", () => {
      const n = new Date();
      state.doses.push({ id: d.id, mg: d.mg, at: n.getHours() * 60 + n.getMinutes(), date: todayISO(n) });
      save(); renderAll();
    });
    box.append(b);
  }

  const list = $("#doseList");
  list.innerHTML = "";
  const today = todayISO();
  state.doses.forEach((d, i) => {
    if (d.date !== today) return;
    const li = el("li");
    li.append(el("span", { class: "t", text: toTime(d.at) }),
      el("span", { text: DRINKS.find((x) => x.id === d.id)?.label || "Drink" }),
      el("span", { class: "mg", text: d.mg + "mg" }));
    const rm = el("button", { type: "button", text: "remove" });
    rm.addEventListener("click", () => { state.doses.splice(i, 1); save(); renderAll(); });
    li.append(rm);
    list.append(li);
  });
  if (!list.children.length) list.append(el("li", { text: "Nothing logged today." }));

  const { rows } = ledger();
  const lastBed = rows.length ? rows[rows.length - 1].bed : 23 * 60;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  const svg = $("#cafChart");
  svg.innerHTML = "";
  const W = 520, H = 240, L = 42, R = 12, T = 16, B = 30;
  const spanMin = 16 * 60;
  const x = (m) => L + ((m - nowMin) / spanMin) * (W - L - R);
  const maxMg = 260;
  const y = (mg) => T + (1 - Math.min(mg, maxMg) / maxMg) * (H - T - B);

  for (const mg of [50, 100, 200]) {
    svg.append(svgEl("line", { x1: L, x2: W - R, y1: y(mg), y2: y(mg), stroke: "rgba(23,25,26,.14)", "stroke-dasharray": "2 4" }));
    const t = svgEl("text", { x: L - 6, y: y(mg) + 4, "text-anchor": "end", "font-size": "10.5", fill: "rgba(23,25,26,.55)" });
    t.textContent = mg; svg.append(t);
  }
  // threshold line
  svg.append(svgEl("line", { x1: L, x2: W - R, y1: y(50), y2: y(50), stroke: "#b3261e", "stroke-width": "1.4", "stroke-dasharray": "6 4" }));
  const tt = svgEl("text", { x: W - R, y: y(50) - 5, "text-anchor": "end", "font-size": "10.5", fill: "#b3261e" });
  tt.textContent = "50 mg — sleep line"; svg.append(tt);

  // real doses (positioned by their own minute, shifted onto the axis)
  const doses = state.doses.filter((d) => d.date === today).map((d) => ({ mg: d.mg, at: d.at - nowMin }));
  let d1 = "";
  for (let m = 0; m <= spanMin; m += 10) {
    const v = caffeineLoad(doses, m);
    d1 += (d1 ? "L" : "M") + x(nowMin + m).toFixed(1) + " " + y(v).toFixed(1);
  }
  if (doses.length) svg.append(svgEl("path", { d: d1, fill: "none", stroke: "#0f5b4a", "stroke-width": "2.4" }));
  else {
    // empty state: show what one 150 mg coffee would do, dashed
    let d2 = "";
    for (let m = 0; m <= spanMin; m += 10) {
      const v = caffeineLoad([{ mg: 150, at: 0 }], m);
      d2 += (d2 ? "L" : "M") + x(nowMin + m).toFixed(1) + " " + y(v).toFixed(1);
    }
    svg.append(svgEl("path", { d: d2, fill: "none", stroke: "rgba(15,91,74,.45)", "stroke-width": "2", "stroke-dasharray": "5 5" }));
    const ht = svgEl("text", { x: L + 8, y: T + 30, "font-size": "10.5", fill: "rgba(15,91,74,.8)" });
    ht.textContent = "if you drank a 150 mg coffee now"; svg.append(ht);
  }

  // bedtime marker
  const bedRel = lastBed >= nowMin ? lastBed : lastBed + DAY;
  if (bedRel - nowMin < spanMin) {
    svg.append(svgEl("line", { x1: x(bedRel), x2: x(bedRel), y1: T, y2: H - B, stroke: "rgba(23,25,26,.5)", "stroke-dasharray": "4 4" }));
    const bt = svgEl("text", { x: x(bedRel) + 4, y: T + 12, "font-size": "10.5", fill: "rgba(23,25,26,.7)" });
    bt.textContent = "bedtime " + toTime(lastBed); svg.append(bt);
  }
  for (let h = 0; h <= 16; h += 4) {
    const m = nowMin + h * 60;
    const t = svgEl("text", { x: x(m), y: H - 10, "text-anchor": "middle", "font-size": "10.5", fill: "rgba(23,25,26,.55)" });
    t.textContent = toTime(m); svg.append(t);
  }

  const residual = caffeineLoad(state.doses.filter((d) => d.date === today).map((d) => ({ mg: d.mg, at: d.at - nowMin })), bedRel - nowMin);
  const curfew = caffeineCurfew(lastBed, 150, 50);
  $("#cafLine").textContent = `Your last recorded bedtime is ${toTime(lastBed)}. ${
    residual > 0 ? `You are heading to bed with about ${Math.round(residual)} mg still on board.` : "Nothing is on board at bedtime right now."}`;
  const cv = $("#cafVerdict");
  if (curfew == null) cv.textContent = "No curfew could be computed.";
  else cv.innerHTML = `A 150 mg coffee is safe before <b>${toTime(curfew)}</b> if you want under 50 mg left at ${toTime(lastBed)}. After that, the caffeine is still working when the lights go out — it does not make you sleepier, it hides the pressure.`;
}

/* ---------- render all ---------- */

function renderAll() {
  renderPassbook();
  renderAlert();
  renderPlan();
  renderCaffeine();
}

/* ---------- events ---------- */

$("#entryForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const date = $("#fDate").value;
  const bed = parseTime($("#fBed").value);
  const wake = parseTime($("#fWake").value);
  if (!date || bed == null || wake == null || sleepMinutes(bed, wake) < 120) {
    $("#verdict").textContent = "That night is under two hours or has a missing time — check the times and record it again.";
    return;
  }
  state.entries = state.entries.filter((x) => x.date !== date);
  state.entries.push({ date, bed, wake });
  save(); renderAll();
  const last = $("#ledgerBody").firstElementChild;
  if (last) last.classList.add("row-new");
});

$("#need").addEventListener("input", (e) => { state.need = Number(e.target.value); save(); renderAll(); });
$("#days").addEventListener("input", (e) => { state.days = Number(e.target.value); save(); renderAll(); });
$("#shift").addEventListener("input", (e) => { state.shift = Number(e.target.value); save(); renderAll(); });
document.querySelectorAll("[data-nap]").forEach((b) =>
  b.addEventListener("click", () => { state.nap = b.dataset.nap; save(); renderAll(); }));

$("#reset").addEventListener("click", () => { state = sampleState(); save(); renderAll(); });

// default the date field to today
$("#fDate").value = todayISO();

renderAll();

// keep the "now" marker honest
setInterval(renderAlert, 60000);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
