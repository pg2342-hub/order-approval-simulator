const test = require("node:test");
const assert = require("node:assert");
const E = require("../docs/engine.js");
const S = require("../scripts/simulate.js");
const { forecastAll } = require("../scripts/forecast.js");
const summary = require("../docs/summary.json");
const data = require("../docs/data.json");

test("orders round up to whole cases and never go negative", () => {
  assert.equal(E.orderFor(23, 10, 5), 15);
  assert.equal(E.orderFor(20, 10, 5), 10);
  assert.equal(E.orderFor(5, 10, 5), 0);
});
test("oldest stock is eaten first and expired stock is binned", () => {
  const r = E.serve([{ left: 1, n: 4 }], 10, 2, 6);
  assert.deepEqual(r, { stock: [{ left: 1, n: 8 }], sold: 6, short: 0, binned: 0 });
  const q = E.serve([{ left: 1, n: 4 }], 10, 2, 1);
  assert.equal(q.binned, 3);
});
test("a sell-out is counted as short", () => {
  assert.deepEqual(E.serve([], 5, 2, 9), { stock: [], sold: 5, short: 4, binned: 0 });
});
test("portions balance over the whole season for every item", () => {
  const ctx = S.setup();
  const T = S.agentTargets(ctx, S.items.map(() => 0.8));
  S.items.forEach((_, i) => {
    const rows = S.runItem(ctx.open, T, i, S.TEST);
    const bought = rows.reduce((s, r) => s + r.order, 0);
    const out = rows.reduce((s, r) => s + r.sold + r.binned, 0);
    assert.equal(bought, out + E.count(rows.at(-1).stock));
  });
});
test("a forecast does not change when later days change", () => {
  const { open } = S.setup();
  const cut = 300;
  const twisted = open.map((d, t) => (t >= cut ? { ...d, sold: d.sold.map((v) => v * 9 + 5) } : d));
  const a = forecastAll(open, 7, { weather: false });
  const b = forecastAll(twisted, 7, { weather: false });
  for (let t = 60; t <= cut; t++) assert.deepEqual(a[t], b[t]);
});
test("an item goes alone only with a clean record on a normal night", () => {
  assert.equal(E.mayGoAlone([false, false], 0, null).alone, true);
  assert.equal(E.mayGoAlone([true, false], 0, null).alone, false);
  assert.equal(E.mayGoAlone([false], 28, "holiday").alone, false);
});
test("the page data adds up to the summary", () => {
  const all = { alone: 0, aloneBad: 0, held: 0, heldBad: 0 };
  data.days.forEach((d) => data.items.forEach((_, i) => {
    const go = !d.why[i] && d.record[i] === 0;
    const bad = d.agentCost[i] > data.bad;
    all[go ? "alone" : "held"]++;
    if (bad) all[go ? "aloneBad" : "heldBad"]++;
  }));
  assert.deepEqual(all, summary.alone["25"]["0"]);
  const cost = data.days.flatMap((d) => d.agentCost).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(cost - summary.cost.agent) < 1);
});
