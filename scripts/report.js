// Runs the season, writes every number the page and the plan use.
const fs = require("fs");
const path = require("path");
const S = require("./simulate.js");
const E = require("../docs/engine.js");
const { items, TUNE, TEST } = S;

const BAD = 25; // dollars lost on one item in one day that count as a bad night
const LOOKBACK = 28;
const DAY = 864e5;
const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d;

const ctx = S.setup();
const { open, F } = ctx;
const inTest = (r) => r.date >= TEST[0] && r.date < TEST[1];

// Everything here is known the night before.
function unusual(t, i) {
  const near = [t - 1, t, t + 1].some((k) => open[k] && open[k].holiday);
  const gap = [t - 1, t + 1].some((k) => open[k] && Math.abs(Date.parse(open[k].date) - Date.parse(open[t].date)) > DAY);
  if (near || gap) return "holiday";
  const same = open.slice(0, t).filter((r) => r.dow === open[t].dow).slice(-8).map((r) => r.sold[i]);
  const usual = same.reduce((a, b) => a + b, 0) / same.length;
  if (F[t][i] > usual * 1.25 || F[t][i] < usual * 0.75) return "size";
  return null;
}

function season(shortWeight = 1, over = {}) {
  const q = S.tune(ctx, S.agentTargets, S.GRID, shortWeight, over);
  const c = S.tune(ctx, S.parTargets, S.CUSHIONS, shortWeight, over);
  const A = S.agentTargets(ctx, q);
  const P = S.parTargets(ctx, c);
  const run = (T) => items.map((_, i) => S.runItem(open, T, i, [TUNE[0], TEST[1]], shortWeight, over));
  return { q, c, A, P, agent: run(A), pars: run(P) };
}
const sum = (rows, k) => rows.filter(inTest).reduce((s, r) => s + r[k], 0);

function sorting(agent, allowed, bad) {
  const o = { alone: 0, aloneBad: 0, held: 0, heldBad: 0 };
  agent.forEach((rows, i) =>
    rows.forEach((r, j) => {
      if (!inTest(r)) return;
      const misses = rows.slice(j - LOOKBACK, j).map((x) => x.cost > bad);
      const go = E.mayGoAlone(misses, allowed, unusual(r.t, i)).alone;
      o[go ? "alone" : "held"]++;
      if (r.cost > bad) o[go ? "aloneBad" : "heldBad"]++;
    }),
  );
  return o;
}

const base = season();
const days = base.agent[0].filter(inTest).length;
const perItem = items.map((it, i) => {
  const side = (rows) => ({ cost: round(sum(rows, "cost")), short: sum(rows, "short"), binned: sum(rows, "binned"), bad: rows.filter((r) => inTest(r) && r.cost > BAD).length });
  return { key: it.key, name: it.name, sold: open.filter(inTest).reduce((s, d) => s + d.sold[i], 0), agent: side(base.agent[i]), pars: side(base.pars[i]) };
});
const both = (s) => {
  const a = items.reduce((x, _, i) => x + sum(s.agent[i], "cost"), 0);
  const p = items.reduce((x, _, i) => x + sum(s.pars[i], "cost"), 0);
  return { agent: round(a), pars: round(p), saved: round((1 - a / p) * 100) };
};
const mae = (f) => items.map((_, i) => { let e = 0, n = 0; open.forEach((d, t) => { if (inTest(d)) { e += Math.abs(f(t)[i] - d.sold[i]); n++; } }); return e / n; });
const { forecastAll } = require("./forecast.js");
const W = forecastAll(open, items.length, { weather: true });
const sold = items.map((_, i) => open.filter(inTest).reduce((s, d) => s + d.sold[i], 0));
const wape = (f) => round((mae(f).reduce((s, v) => s + v, 0) * days) / sold.reduce((s, v) => s + v, 0) * 100, 1);

// The same pars, kept fresher. Cushions are tuned again on 2014 for each reset.
const fresher = (every) => {
  const make = (c, q) => S.parTargets(c, q, every);
  const T = make(ctx, S.tune(ctx, make, S.CUSHIONS));
  const cost = items.map((_, i) => sum(S.runItem(open, T, i, [TUNE[0], TEST[1]]), "cost"));
  const all = cost.reduce((s, v) => s + v, 0);
  return { pars: round(all), saved: round((1 - both(base).agent / all) * 100), items: cost.map((v) => round(v)) };
};
// On normal nights only: does a clean record tell good orders from bad ones?
const recordOnly = (skip) => {
  const o = { clean: 0, cleanBad: 0, other: 0, otherBad: 0 };
  base.agent.forEach((rows, i) => {
    if (items[i].key === skip) return;
    rows.forEach((r, j) => {
      if (!inTest(r) || unusual(r.t, i)) return;
      const k = rows.slice(j - LOOKBACK, j).some((x) => x.cost > BAD) ? "other" : "clean";
      o[k]++;
      if (r.cost > BAD) o[k + "Bad"]++;
    });
  });
  return o;
};

const summary = {
  test: { from: TEST[0], to: "2015-11-07", days, orders: days * items.length },
  tuned_on: { from: TUNE[0], to: "2014-12-31" },
  bad_night_dollars: BAD,
  forecast_error_pct: { agent: wape((t) => F[t]), with_weather: wape((t) => W[t]), same_day_last_week: wape((t) => { const w = Date.parse(open[t].date) - 7 * DAY; return (open.find((d) => Date.parse(d.date) === w) || open[t - 7]).sold; }) },
  cost: both(base),
  items: perItem,
  pars_reset: { every_28_open_days: fresher(28), every_7_open_days: fresher(7) },
  normal_nights: { all_items: recordOnly(), without_calamari: recordOnly("calamari") },
  alone: { 15: {}, 25: {}, 40: {} },
  by_day_type: ["usual", "holiday", "size"].map((kind) => {
    const pick = (runs) => runs.reduce((s, rows, i) => s + rows.filter((r) => inTest(r) && (unusual(r.t, i) || "usual") === kind).reduce((a, r) => a + r.cost, 0), 0);
    const n = base.agent.reduce((s, rows, i) => s + rows.filter((r) => inTest(r) && (unusual(r.t, i) || "usual") === kind).length, 0);
    return { kind, orders: n, agent: round(pick(base.agent)), pars: round(pick(base.pars)) };
  }),
  what_if: {
    half_of_guests_switch: both(season(0.5)),
    everything_keeps_two_days: both(season(1, { life: 2 })),
    everything_keeps_one_day: both(season(1, { life: 1 })),
    single_portion_packs: both(season(1, { pack: 1 })),
  },
};
for (const bad of [15, 25, 40]) for (const k of [0, 1, 2, 3, 28]) summary.alone[bad][k] = sorting(base.agent, k, bad);
fs.writeFileSync(path.join(__dirname, "../docs/summary.json"), JSON.stringify(summary, null, 1) + "\n");

// Page data: one record per test day.
const start = open.findIndex(inTest);
const page = {
  items,
  bad: BAD,
  startStock: base.agent.map((rows) => rows.filter((r) => !inTest(r)).at(-1).stock),
  days: open.slice(start).map((d, k) => {
    const t = start + k;
    const same = open.slice(0, t).filter((r) => r.dow === d.dow).slice(-4);
    return {
      date: d.date,
      holiday: d.holiday,
      sold: d.sold,
      last: items.map((_, i) => same.map((r) => r.sold[i])),
      forecast: F[t].map((v) => round(v, 1)),
      target: base.A[t].map((v) => round(v, 3)),
      par: base.P[t].map((v) => round(v, 3)),
      why: items.map((_, i) => unusual(t, i)),
      record: items.map((_, i) => { const j = base.agent[i].findIndex((r) => r.t === t); return base.agent[i].slice(j - LOOKBACK, j).filter((r) => r.cost > BAD).length; }),
      agentCost: items.map((_, i) => round(base.agent[i].find((r) => r.t === t).cost, 2)),
      agentStock: items.map((_, i) => base.agent[i].find((r) => r.t === t).stock),
    };
  }),
};
fs.writeFileSync(path.join(__dirname, "../docs/data.json"), JSON.stringify(page) + "\n");
console.log(JSON.stringify(summary, null, 1));
