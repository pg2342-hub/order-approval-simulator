const $ = (id) => document.getElementById(id);
const money = (v) => "$" + Math.round(v).toLocaleString("en-US");
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKS = { ordinary: "2015-08-03", easter: "2015-03-30", rough: "2015-06-15" };
const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
let D, items, days, allowed = 0, G;

const when = (d) => new Date(d.date + "T00:00:00Z");
const dayName = (d) => DAYS[when(d).getUTCDay()];
const shortDate = (d) => MONTHS[when(d).getUTCMonth()] + " " + when(d).getUTCDate();
// The record on file is a count of bad orders in the last 28; the engine takes the list.
const check = (d, i) => Engine.mayGoAlone(Array(d.record[i]).fill(true), allowed, d.why[i]);
function reason(d, i) {
  const c = check(d, i);
  if (c.alone) return "Could go alone";
  if (c.why === "holiday") return "Look first: holiday near";
  if (c.why === "size") return "Look first: unusual forecast";
  return "Look first: " + plural(d.record[i], "bad order") + " in last 28";
}

function start(date) {
  const k0 = days.findIndex((d) => d.date === date);
  const stock = days[k0 - 1].agentStock;
  G = { k0, n: 0, you: stock, agent: stock, par: stock, cost: { you: 0, agent: 0, par: 0 }, perItem: items.map(() => ({ you: 0, agent: 0, changed: 0 })), changed: 0, last: null };
  // Load the night before the week starts so the results side is never empty.
  const p = days[k0 - 1];
  const before = days[k0 - 2].agentStock;
  G.last = { day: p, rows: items.map((it, i) => Engine.serve(before[i], Engine.orderFor(p.target[i], Engine.count(before[i]), it.pack), it.life, p.sold[i])), byAgent: true };
  draft();
  render();
}
const suggest = (d, stock, key) => items.map((it, i) => Engine.orderFor(d[key][i], Engine.count(stock[i]), it.pack));
function draft() {
  if (G.n > 6) return;
  G.suggested = suggest(days[G.k0 + G.n], G.you, "target");
  G.order = [...G.suggested];
}
function send() {
  const d = days[G.k0 + G.n];
  const orders = { you: G.order, agent: suggest(d, G.agent, "target"), par: suggest(d, G.par, "par") };
  let rows;
  for (const who of ["you", "agent", "par"]) {
    const out = items.map((it, i) => Engine.serve(G[who][i], orders[who][i], it.life, d.sold[i]));
    G[who] = out.map((r) => r.stock);
    out.forEach((r, i) => {
      const c = Engine.cost(r, items[i]);
      G.cost[who] += c;
      if (who !== "par") G.perItem[i][who] += c;
    });
    if (who === "you") rows = out;
  }
  G.order.forEach((v, i) => { if (v !== G.suggested[i]) { G.changed++; G.perItem[i].changed++; } });
  G.last = { day: d, rows, byAgent: false };
  G.n++;
  draft();
  render();
  // On a phone the button sits below the sheet, so bring the next one into view.
  const next = G.n > 6 ? $("final") : $("sheet");
  if (next.getBoundingClientRect().top < 0) next.scrollIntoView({ block: "start" });
  if (G.n > 6) $("again").focus({ preventScroll: true });
}

function render() {
  const over = G.n > 6;
  $("dots").innerHTML = Array.from({ length: 7 }, (_, j) => `<i class="${j < G.n ? "done" : j === G.n ? "now" : ""}"></i>`).join("");
  $("sheet").hidden = over;
  $("final").hidden = !over;
  if (!over) {
    const d = days[G.k0 + G.n];
    $("stitle").textContent = `Orders for ${dayName(d)}, ${shortDate(d)}`;
    const n = items.filter((_, i) => check(d, i).alone).length;
    $("ssub").textContent = (d.holiday ? "Public holiday. " : "") + (n === 0 ? "Every order needs a look tonight." : n === 7 ? "All 7 orders could go without you." : `${n} of 7 could go without you. Look at the other ${7 - n}.`);
    $("rows").innerHTML = items.map((it, i) => {
      const alone = check(d, i).alone;
      return `<li class="${alone ? "" : "look"}"><div class="who"><b>${it.name}</b><span class="st">${reason(d, i)}</span></div>
      <div class="num"><small>On shelf</small>${Engine.count(G.you[i])}</div>
      <div class="num"><small>Last 4 ${dayName(d).slice(0, 3)}</small>${d.last[i].join(" ")}</div>
      <div class="num"><small>Forecast</small>${Math.round(d.forecast[i])}</div>
      <div class="step"><button type="button" data-i="${i}" data-s="-1" aria-label="Order less ${it.name}">&minus;</button><output id="o${i}">${G.order[i]}</output><button type="button" data-i="${i}" data-s="1" aria-label="Order more ${it.name}">+</button></div></li>`;
    }).join("");
    marks();
  } else finish();
  const L = G.last;
  $("ltitle").textContent = `${dayName(L.day)}, ${shortDate(L.day)}`;
  $("lsub").textContent = L.byAgent ? "The night before you took over, on the agent's orders." : "What happened with your orders.";
  $("lrows").innerHTML = L.rows.map((r, i) => {
    const bits = [];
    if (r.short) bits.push(`ran out, ${r.short} short`);
    if (r.binned) bits.push(`${r.binned} thrown out`);
    const c = Engine.cost(r, items[i]);
    return `<tr class="${c > D.bad ? "bad" : ""}"><td>${items[i].name}</td><td class="r">${r.sold}</td><td>${bits.join(", ") || "fine"}</td><td class="r">${c ? money(c) : "$0"}</td></tr>`;
  }).join("");
  for (const w of ["you", "agent", "par"]) $("c-" + w).textContent = money(G.cost[w]);
  $("sofar").textContent = G.n === 0 ? "Nothing sent yet" : `After ${plural(G.n, "night")}`;
}
function marks() {
  items.forEach((_, i) => {
    $("o" + i).textContent = G.order[i];
    $("o" + i).classList.toggle("changed", G.order[i] !== G.suggested[i]);
  });
  const c = G.order.filter((v, i) => v !== G.suggested[i]).length;
  $("send").textContent = c ? `Send with ${plural(c, "change")}` : "Send as suggested";
}
function finish() {
  const gap = Math.round(G.cost.you) - Math.round(G.cost.agent);
  let t;
  if (G.changed === 0) t = "You approved every order as suggested, so your week matches the agent's.";
  else if (gap === 0) t = `You made ${plural(G.changed, "change")} and ended level with the agent.`;
  else t = `You made ${plural(G.changed, "change")}, and the week cost ${money(Math.abs(gap))} ${gap < 0 ? "less" : "more"} than the agent's own orders would have.`;
  $("ftext").textContent = t;
  const touched = items.map((it, i) => ({ it, p: G.perItem[i] })).filter((x) => x.p.changed);
  $("fitems").innerHTML = touched.map(({ it, p }) => {
    const g = Math.round(p.you) - Math.round(p.agent);
    return `<li><b>${it.name}</b><span>${plural(p.changed, "change")}</span><span>${g === 0 ? "no difference" : money(Math.abs(g)) + (g < 0 ? " saved" : " lost")}</span></li>`;
  }).join("");
  let alone = 0, bad = 0;
  for (let j = 0; j < 7; j++) items.forEach((_, i) => {
    const d = days[G.k0 + j];
    if (check(d, i).alone) { alone++; if (d.agentCost[i] > D.bad) bad++; }
  });
  $("falone").textContent = alone ? `${alone} of the 49 orders could have gone out without you at this setting. On the agent's own orders, ${bad === 0 ? "none" : bad} of those went badly.` : "None of the 49 orders could have gone out without you at this setting.";
}

function map() {
  const s = { alone: 0, bad: 0, held: 0, heldBad: 0 };
  const cols = [];
  days.forEach((d, k) => {
    const w = Math.floor((when(d) - Date.UTC(2014, 11, 29)) / 6048e5);
    const c = (cols[w] ??= { d, n: 0, alone: items.map(() => 0), bad: items.map(() => 0) });
    c.n++;
    items.forEach((_, i) => {
      const go = check(d, i).alone;
      const b = d.agentCost[i] > D.bad;
      s[go ? "alone" : "held"]++;
      if (b) s[go ? "bad" : "heldBad"]++;
      if (go) { c.alone[i]++; if (b) c.bad[i]++; }
    });
  });
  const all = s.alone + s.held;
  $("m-alone").textContent = Math.round((s.alone / all) * 100) + "%";
  $("m-alone-t").textContent = `of orders go out alone (${s.alone.toLocaleString("en-US")} of ${all.toLocaleString("en-US")})`;
  $("m-bad").textContent = ((s.bad / s.alone) * 100).toFixed(1);
  $("m-bad-t").textContent = `of every 100 sent alone go badly (${s.bad} in ten months), against ${((s.heldBad / s.held) * 100).toFixed(1)} of every 100 held back`;
  $("m-look").textContent = (s.held / days.length).toFixed(1);
  $("m-look-t").textContent = "orders a night left for the manager to check, out of 7";
  const X = 74, W = 14, H = 24, step = 15, rowH = 34;
  let g = "";
  items.forEach((it, i) => {
    const y = 8 + i * rowH;
    g += `<text x="0" y="${y + 16}">${it.name}</text>`;
    cols.forEach((c, w) => {
      const h = (c.alone[i] / c.n) * H;
      g += `<rect x="${X + w * step}" y="${y}" width="${W - 1}" height="${H}" rx="2" class="cell"/>`;
      if (h) g += `<rect x="${X + w * step}" y="${y + H - h}" width="${W - 1}" height="${h}" rx="2" class="go"/>`;
      if (c.bad[i]) g += `<circle cx="${X + w * step + 6.5}" cy="${y + H / 2}" r="3.6" class="dot"/>`;
    });
  });
  let seen = -1;
  cols.forEach((c, w) => {
    const m = when(c.d).getUTCMonth();
    if (m !== seen && w < cols.length - 1) g += `<text x="${X + w * step}" y="${8 + 7 * rowH + 10}">${MONTHS[m]}</text>`;
    seen = m;
  });
  $("map").setAttribute("viewBox", `0 0 ${X + cols.length * step} ${8 + 7 * rowH + 16}`);
  $("map").innerHTML = g;
}

function table(s) {
  $("ptable").innerHTML = s.items.map((r) => `<tr><td>${r.name}</td><td class="r sold">${r.sold.toLocaleString("en-US")}</td><td class="r">${money(r.pars.cost)}</td><td class="r">${money(r.agent.cost)}</td><td class="r">${r.pars.cost - r.agent.cost > 50 ? "<b>" + money(r.pars.cost - r.agent.cost) + " less</b>" : Math.abs(r.pars.cost - r.agent.cost) <= 50 ? "about even" : money(r.agent.cost - r.pars.cost) + " more"}</td></tr>`).join("");
}

function choose(group, btn) {
  group.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b === btn)));
}
// Arrow keys move within a button group, as they do for radio buttons.
function roving(group) {
  const all = [...group.querySelectorAll("button")];
  const tabs = () => all.forEach((b) => (b.tabIndex = b.getAttribute("aria-checked") === "true" ? 0 : -1));
  group.addEventListener("click", tabs);
  group.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = all[(all.indexOf(e.target) + step + all.length) % all.length];
    next.click();
    next.focus();
  });
  tabs();
}
$("rows").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const i = +b.dataset.i;
  G.order[i] = Math.max(0, G.order[i] + b.dataset.s * items[i].pack);
  marks();
});
$("send").addEventListener("click", send);
$("again").addEventListener("click", () => start(days[G.k0].date));
$("weeks").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  choose($("weeks"), b);
  let date = WEEKS[b.dataset.w];
  if (!date) {
    const mondays = days.filter((d, k) => k > 1 && k + 7 <= days.length && when(d).getUTCDay() === 1);
    date = mondays[Math.floor(Math.random() * mondays.length)].date;
  }
  start(date);
});
document.querySelectorAll(".strict").forEach((s) => s.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  allowed = +b.dataset.k;
  choose(s, b);
  map();
  // Keep any changes already made to tonight's sheet.
  const keep = G.order;
  render();
  if (G.n <= 6) { G.order = keep; marks(); }
}));
document.querySelectorAll(".seg").forEach(roving);
Promise.all([fetch("data.json").then((r) => r.json()), fetch("summary.json").then((r) => r.json())]).then(([d, s]) => {
  D = d; items = d.items; days = d.days;
  start(WEEKS.ordinary);
  map();
  table(s);
});
