// Fills the page template with the numbers in docs/summary.json.
const fs = require("fs");
const path = require("path");
const s = require("../docs/summary.json");
const n = (v) => v.toLocaleString("en-US");
const per = (bad, all) => ((bad / all) * 100).toFixed(1);
const hol = s.by_day_type.find((d) => d.kind === "holiday");
const a = (b) => s.alone[b]["0"];
const nn = s.normal_nights;
const v = {
  AG: n(s.cost.agent), PA: n(s.cost.pars), SV: s.cost.saved, HA: n(hol.agent), HP: n(hol.pars),
  FE: s.forecast_error_pct.agent, LW: s.forecast_error_pct.same_day_last_week,
  L1: s.what_if.everything_keeps_one_day.saved, HF: s.what_if.half_of_guests_switch.saved,
  B15: per(a(15).aloneBad, a(15).alone), H15: per(a(15).heldBad, a(15).held),
  B40: per(a(40).aloneBad, a(40).alone), H40: per(a(40).heldBad, a(40).held),
  W7: n(s.pars_reset.every_7_open_days.pars), S7: s.pars_reset.every_7_open_days.saved,
  CR: per(nn.all_items.cleanBad, nn.all_items.clean), OR: per(nn.all_items.otherBad, nn.all_items.other),
  CC: per(nn.without_calamari.cleanBad, nn.without_calamari.clean), OC: per(nn.without_calamari.otherBad, nn.without_calamari.other),
  DAYS: n(s.test.days), ORD: n(s.test.orders),
};
const page = fs.readFileSync(path.join(__dirname, "page.html"), "utf8").replace(/@([A-Z0-9]+)@/g, (_, k) => {
  if (!(k in v)) throw new Error("no value for " + k);
  return v[k];
});
fs.writeFileSync(path.join(__dirname, "../docs/index.html"), page);
