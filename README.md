# Order Approval Simulator

**Demo page:** https://pranavgudise.dev/order-approval-simulator/

Play a restaurant manager for a week. Each night an ordering agent suggests tomorrow's order for seven ingredients; you approve it or change it, then see what guests really ordered, what ran out, and what was thrown away. Under the game, a season map shows which of those orders could have gone out without a manager's check.

## What it found

All results are from 310 open days in 2015. Each item's cushion was chosen on March to December 2014. The $25 line, the 28 orders, and the 25% band around a normal day were set by hand.

- **Which orders can go alone.** If an item needs 28 clean orders in a row, a normal forecast and no holiday next to tomorrow, 758 of 2,170 orders (35%) go out alone. 2.0 in every 100 of those cost the kitchen more than $25 the next day, against 3.6 in every 100 held back.
- **The kind of night was a better guide than the record.** On normal nights, orders with a clean record went badly 2.0 times in 100 against 3.2 for the rest, and without calamari, which sells too little to lose $25 often, that is 2.8 against 3.2. A real rule needs a dollar line for each item. Ignoring the record and holding only holidays and unusual forecasts sends 85% alone at 2.7 bad orders per 100, against 5.1 per 100 held. That leaves the manager about one order a night to check on average.
- **Where the forecast helps.** The agent's orders lost 19% less to sell-outs and waste than weekday pars reset every eight weeks, and 10% less than pars reset every week. Either way the gain is in chicken, koefte, and steak. The other four items were about even or slightly better on pars, and around public holidays the agent did no better than the pars.
- **Weather added nothing at this restaurant** to a forecast that already knew the weekday and recent sales.

## Data and assumptions

Daily sales come from one restaurant in Stuttgart: Fabian Taigel and Jan Meller (2020), *Data for: Machine learning for inventory management*, Mendeley Data, [doi:10.17632/7s3ys9ntnz.1](https://doi.org/10.17632/7s3ys9ntnz.1), CC BY 4.0. The two CSV files in `data/` are the copy in [ddop](https://github.com/opimwue/ddop), unchanged.

Food costs, margins, shelf lives, case sizes (`data/items.json`) and a delivery every morning are assumptions. The house pars are a stand-in for a manager's own numbers, which the data does not hold. The counts say where bad orders land, and cannot say how many a manager would have caught. Sales on a day the real restaurant ran out understate demand.

## How it works

1. `scripts/forecast.js` makes one-day-ahead forecasts from earlier days only: recent sales, the last four same weekdays, the weekday and the holiday calendar.
2. `docs/engine.js` is the stock math shared by the page, the scripts and the tests: case rounding, oldest stock first, expiry, and the rule for going alone.
3. `scripts/simulate.js` picks each item's cushion on 2014 and runs 2015 for the agent and for the pars.
4. `scripts/report.js` writes `docs/summary.json` and `docs/data.json`; `scripts/build_demo.js` fills the page.

## Run it yourself

Node 20 or later, nothing to install.

```
node scripts/report.js
node scripts/build_demo.js && python3 scripts/demo_chrome.py docs/index.html --repo order-approval-simulator
node --test tests/*.test.js
```
