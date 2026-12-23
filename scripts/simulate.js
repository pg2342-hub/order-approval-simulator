const E = require("../docs/engine.js");
const { load } = require("./load.js");
const { forecastAll, mean } = require("./forecast.js");
const items = require("../data/items.json");

const TUNE = ["2014-03-01", "2015-01-01"]; // settings are chosen here
const TEST = ["2015-01-02", "2015-11-08"]; // and every reported number comes from here

function quantile(a, q) {
  const s = [...a].sort((x, y) => x - y);
  const p = (s.length - 1) * q;
  const i = Math.floor(p);
  return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (p - i);
}

function setup() {
  const open = load().filter((d) => !d.closed);
  const F = forecastAll(open, items.length, { weather: false });
  return { open, F };
}

// Agent's shelf target: tomorrow's forecast stretched by how far off it has recently been.
function agentTargets({ open, F }, q) {
  return open.map((_, t) => {
    if (!F[t]) return null;
    return items.map((_, i) => {
      const ratios = [];
      for (let s = Math.max(0, t - 90); s < t; s++) if (F[s]) ratios.push(open[s].sold[i] / Math.max(F[s][i], 0.5));
      return F[t][i] * (ratios.length >= 20 ? quantile(ratios, q[i]) : 1.15);
    });
  });
}

// House pars: one number per item per weekday, the last 8 same weekdays plus a cushion,
// reset every 8 weeks (56 open days) unless told otherwise.
function parTargets({ open }, cushion, every = 56) {
  let pars = null;
  return open.map((d, t) => {
    if (t < 60) return null;
    if (!pars || (t - 60) % every === 0) {
      pars = [0, 1, 2, 3, 4, 5, 6].map((w) => {
        const same = open.slice(0, t).filter((r) => r.dow === w).slice(-8);
        return items.map((_, i) => mean(same.map((r) => r.sold[i])));
      });
    }
    return pars[d.dow].map((v, i) => v * (1 + cushion[i]));
  });
}

// Runs one item through the days; returns one row per open day in the window.
function runItem(open, targets, i, [from, to], shortWeight = 1, over = {}) {
  const it = { ...items[i], ...over };
  let stock = [];
  const rows = [];
  open.forEach((d, t) => {
    if (d.date < from || d.date >= to || !targets[t]) return;
    const onHand = E.count(stock);
    const order = E.orderFor(targets[t][i], onHand, it.pack);
    const r = E.serve(stock, order, it.life, d.sold[i]);
    stock = r.stock;
    rows.push({ t, date: d.date, onHand, order, ...r, cost: E.cost(r, it, shortWeight) });
  });
  return rows;
}
const total = (rows) => rows.reduce((s, r) => s + r.cost, 0);

const GRID = [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95];
const CUSHIONS = [-0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8];
function tune(ctx, make, grid, shortWeight = 1, over = {}) {
  const runs = grid.map((g) => make(ctx, items.map(() => g)));
  return items.map((_, i) => {
    let best = null;
    grid.forEach((g, k) => {
      const c = total(runItem(ctx.open, runs[k], i, TUNE, shortWeight, over));
      if (!best || c < best.c) best = { g, c };
    });
    return best.g;
  });
}
module.exports = { setup, agentTargets, parTargets, runItem, tune, total, quantile, GRID, CUSHIONS, TUNE, TEST, items };
