// Kitchen stock math shared by the page, the scripts and the tests.
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make();
  else root.Engine = make();
})(this, function () {
  // A stock is a list of {left, n}: n portions with `left` service days to go, oldest first.
  const count = (stock) => stock.reduce((s, b) => s + b.n, 0);

  // Cases needed to bring the shelf up to `target` portions.
  function orderFor(target, onHand, pack) {
    return Math.max(0, Math.ceil((target - onHand) / pack - 1e-9)) * pack;
  }

  // One service day: the delivery lands, guests eat the oldest stock first, expired stock is binned.
  function serve(stock, delivered, life, wanted) {
    const shelf = stock.map((b) => ({ ...b }));
    if (delivered > 0) shelf.push({ left: life, n: delivered });
    let need = wanted;
    for (const b of shelf) {
      const take = Math.min(b.n, need);
      b.n -= take;
      need -= take;
    }
    let binned = 0;
    const next = [];
    for (const b of shelf) {
      if (b.n === 0) continue;
      if (b.left <= 1) binned += b.n;
      else next.push({ left: b.left - 1, n: b.n });
    }
    return { stock: next, sold: wanted - need, short: need, binned };
  }

  const cost = (r, item, shortWeight = 1) => r.short * item.margin * shortWeight + r.binned * item.food;

  // Did this item earn the right to go out alone tonight?
  // misses: true/false for each of the last nights. reason: null, or why tonight is unusual.
  function mayGoAlone(misses, allowed, reason) {
    if (reason) return { alone: false, why: reason };
    const n = misses.filter(Boolean).length;
    if (n > allowed) return { alone: false, why: "record" };
    return { alone: true, why: null };
  }

  return { count, orderFor, serve, cost, mayGoAlone };
});
