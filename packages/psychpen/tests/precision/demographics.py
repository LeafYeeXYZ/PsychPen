"""Reproduce the batch comparison fixtures with high-precision formulas, enumeration and base R."""

from itertools import combinations
from pathlib import Path
from subprocess import check_output

from mpmath import mp


def reference(precision):
    mp.dps = precision
    samples = [[1, 2, 4, 5], [2, 3, 7], [4, 7, 9, 10, 15]]
    scores = sum(samples, [])

    def mean(data):
        return mp.fsum(data) / len(data)

    def ss(data):
        center = mean(data)
        return sum((x - center) ** 2 for x in data)

    def ranks(data):
        return [sum(z < x for z in data) + mp.mpf(1 + data.count(x)) / 2 for x in data]

    def pair(a, b):
        n, m = len(a), len(b)
        if method == "rank":
            r = ranks(a + b)
            obs = sum(r[:n])
            totals = [sum(c) for c in combinations(r, n)]
            tail = min(sum(t <= obs for t in totals), sum(t >= obs for t in totals))
            u = obs - n * (n + 1) // 2
            return [u, min(1, mp.mpf(2 * tail) / len(totals)), 2 * u / (n * m) - 1]
        delta = mean(a) - mean(b)
        df = n + m - 2
        pooled = (ss(a) + ss(b)) / df
        variance = pooled * (n + m) / (n * m)
        if method == "welch":
            v, w = ss(a) / (n * (n - 1)), ss(b) / (m * (m - 1))
            variance = v + w
            df = variance**2 / (v**2 / (n - 1) + w**2 / (m - 1))
        t = delta / mp.sqrt(variance)
        p = mp.betainc(mp.mpf(df) / 2, mp.mpf("0.5"), 0, df / (df + t**2), regularized=True)
        return [t, df, p, delta / mp.sqrt(pooled)]

    def omnibus():
        if method == "rank":
            r = ranks(scores)
            residual = ss(r[:4]) + ss(r[4:7]) + ss(r[7:])
            h = (len(r) - 1) * (1 - residual / ss(r))
            return [h, 2, mp.exp(-h / 2), h / (len(r) - 1)]
        within = sum(ss(s) for s in samples)
        eta = 1 - within / ss(scores)
        df = mp.mpf(len(scores) - len(samples))
        f = df * eta / (2 * (1 - eta))
        if method == "welch":
            weights = [len(s) * (len(s) - 1) / ss(s) for s in samples]
            total = sum(weights)
            correction = sum((1 - w / total) ** 2 / (len(s) - 1)
                             for s, w in zip(samples, weights))
            df = 8 / (3 * correction)
            between = sum(weights[i] * weights[j] * (mean(samples[i]) - mean(samples[j])) ** 2
                          for i, j in combinations(range(3), 2)) / total
            f = between / (2 + correction / 2)
        return [f, 2, df, (1 + 2 * f / df) ** (-df / 2), eta]

    for method in ("standard", "welch", "rank"):
        overall = [omnibus(), pair(scores[:7], scores[7:])]
        pairs = [pair(a, b) for a, b in combinations(samples, 2)]
        for family in (overall, pairs):
            probabilities = sorted(row[-2] for row in family)
            for row in family:
                adjusted = max((len(family) - i) * p for i, p in enumerate(probabilities)
                               if p <= row[-2])
                yield [*row, min(1, adjusted)]


base = check_output(["Rscript", "--vanilla", Path(__file__).parents[1] / "demographicsReference.R"],
                    text=True)
rows = [list(map(float, line.split())) for line in base.splitlines()]
low_rows, high_rows = list(reference(80)), list(reference(120))
assert len(low_rows) == len(high_rows) == len(rows)
for low, high, r in zip(low_rows, high_rows, rows):
    assert len(low) == len(high) == len(r)
    for x, y, z in zip(low, high, r):
        assert abs(x - y) < mp.mpf("1e-60")
        assert abs(y - z) <= mp.mpf("1e-12") * max(1, abs(y)), (y, z)
    print([float(v) for v in high])
