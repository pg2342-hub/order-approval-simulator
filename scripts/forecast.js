// One-day-ahead forecasts that only ever see earlier days.
// For each item, sales divided by its trailing 28-open-day average is fitted with a small
// ridge regression, refitted every 28 days on everything before that day.
const HISTORY = 56; // open days needed before the first forecast
const REFIT = 28;

function solve(A, b) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    for (let r = i + 1; r < n; r++) {
      const f = M[r][i] / M[i][i];
      for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c];
    }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let c = i + 1; c < n; c++) s -= M[i][c] * x[c];
    x[i] = s / M[i][i];
  }
  return x;
}

function ridge(X, y, lambda) {
  const n = X[0].length;
  const A = Array.from({ length: n }, () => Array(n).fill(0));
  const b = Array(n).fill(0);
  X.forEach((r, k) => {
    for (let i = 0; i < n; i++) {
      b[i] += r[i] * y[k];
      for (let j = 0; j < n; j++) A[i][j] += r[i] * r[j];
    }
  });
  for (let i = 0; i < n; i++) A[i][i] += lambda;
  return solve(A, b);
}

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

function features(open, t, item, weather) {
  const d = open[t];
  const level = Math.max(mean(open.slice(t - 28, t).map((r) => r.sold[item])), 0.5);
  const same = open.slice(Math.max(0, t - 60), t).filter((r) => r.dow === d.dow).slice(-4);
  const f = [1];
  for (let w = 0; w < 6; w++) f.push(d.dow === w ? 1 : 0);
  f.push(mean(open.slice(t - 7, t).map((r) => r.sold[item])) / level);
  f.push(mean(same.map((r) => r.sold[item])) / level);
  f.push(d.holiday);
  if (weather) f.push((d.temp - 10) / 10, Math.min(d.rain, 10) / 10, d.sun / 600);
  return { f, level };
}

// Returns forecasts[t][item] for each open day, or null before there is enough history.
function forecastAll(open, nItems, { weather = true, lambda = 3 } = {}) {
  const out = open.map(() => null);
  for (let item = 0; item < nItems; item++) {
    let beta = null;
    for (let t = HISTORY; t < open.length; t++) {
      if (beta === null || (t - HISTORY) % REFIT === 0) {
        const X = [];
        const y = [];
        for (let s = 28; s < t; s++) {
          const { f, level } = features(open, s, item, weather);
          X.push(f);
          y.push(open[s].sold[item] / level);
        }
        beta = ridge(X, y, lambda);
      }
      const { f, level } = features(open, t, item, weather);
      (out[t] ??= Array(nItems).fill(0))[item] = Math.max(0, level * f.reduce((s, v, i) => s + v * beta[i], 0));
    }
  }
  return out;
}
module.exports = { forecastAll, HISTORY, mean };
