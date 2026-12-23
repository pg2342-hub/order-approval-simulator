// Reads the two public YAZ files into one list of days.
const fs = require("fs");
const path = require("path");
const ITEMS = ["calamari", "fish", "shrimp", "chicken", "koefte", "lamb", "steak"];
function csv(file) {
  const [head, ...rows] = fs.readFileSync(path.join(__dirname, "..", "data", file), "utf8").trim().split(/\r?\n/);
  const keys = head.split(",");
  return rows.map((r) => Object.fromEntries(r.split(",").map((v, i) => [keys[i], v])));
}
function load() {
  const x = csv("yaz_data.csv");
  const y = csv("yaz_target.csv");
  if (x.length !== y.length) throw new Error("rows do not line up");
  return x.map((r, i) => ({
    date: r.date,
    dow: new Date(r.date + "T00:00:00Z").getUTCDay(),
    holiday: +r.is_holiday,
    closed: +r.is_closed,
    temp: +r.temperature,
    rain: +r.rain,
    sun: +r.sunshine,
    sold: ITEMS.map((k) => +y[i][k]),
  }));
}
module.exports = { load, ITEMS };
