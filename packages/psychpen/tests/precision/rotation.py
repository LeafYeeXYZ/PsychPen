"""Solve two-factor MINRES and target rotation independently in two precisions.

分别用两种精度独立求解双因子 MINRES 与目标旋转。
"""

import json
import sys

from mpmath import mp


def minimum(score, start):
    root = mp.findroot(score, tuple(start), tol=mp.mpf("1e-64"))
    assert max(map(abs, score(*root))) < mp.mpf("1e-55")
    hessian = mp.jacobian(score, root)
    assert mp.norm(hessian - hessian.T) < mp.mpf("1e-40")
    mp.cholesky((hessian + hessian.T) / 2)
    return root


def solve(sample):
    # Integer cross-products avoid rounding the original bfi responses.
    cols = list(zip(*sample))
    n = len(sample)
    s = [[n * sum(v*w for v, w in zip(x, y)) - sum(x)*sum(y) for y in cols] for x in cols]
    r = mp.matrix([[s[i][j] / mp.sqrt(s[i][i]*s[j][j]) for j in range(6)] for i in range(6)])
    mp.cholesky(r)
    # Remove the one free orthogonal angle by placing item 1 on axis 1.
    free = [(i, j) for i in range(6) for j in range(2) if (i, j) != (0, 1)]

    def pattern(z):
        a = mp.matrix(6, 2)
        for v, (i, j) in zip(z, free):
            a[i, j] = v
        return a

    def score(*z):
        a = pattern(z)
        d = a*a.T - r
        for i in range(6):
            d[i, i] = 0
        g = d*a
        return [g[i, j] for i, j in free]

    start = [mp.mpf(".7") if (i < 3) == (j == 0) else mp.zero for i, j in free]
    a = pattern(minimum(score, start))
    assert all(0 < mp.norm(a[i, :])**2 < mp.mpf(".995") for i in range(6))

    def rotate(x, y):
        t = mp.matrix([[mp.cos(x), mp.sin(y)], [mp.sin(x), mp.cos(y)]])
        return a * (t.T ** -1), t.T * t

    def loss(x, y):
        load, _ = rotate(x, y)
        return sum(load[i, int(i < 3)]**2 for i in range(6))

    def gradient(x, y):
        return [mp.diff(loss, (x, y), d) for d in [(1, 0), (0, 1)]]

    load, phi = rotate(*minimum(gradient, [0, 0]))
    mp.cholesky(phi)
    assert mp.norm(a*a.T - load*phi*load.T) < mp.mpf("1e-60")
    return load, phi


def tucker(a, b):
    def norm(l):
        return l * mp.diag([1 / mp.norm(l[:, i]) for i in range(2)])

    return norm(a).T * norm(b)


def calculate(data):
    rows = data["rows"]
    records = data["records"]
    ref, phi = solve(records)
    draws = []
    congruence = [mp.zero, mp.zero]
    primary = [0] * 6
    for indices in rows:
        l, _ = solve([records[i-1] for i in indices])
        scores = tucker(ref, l)
        order = max([(0, 1), (1, 0)], key=lambda p: sum(abs(scores[j, p[j]]) for j in range(2)))
        aligned = mp.matrix(6, 2)
        for j, h in enumerate(order):
            aligned[:, j] = mp.sign(scores[j, h]) * l[:, h]
            congruence[j] += abs(scores[j, h]) / len(rows)
        draws.append(list(aligned))
        for i in range(6):
            primary[i] += (abs(ref[i, 0]) > abs(ref[i, 1])) == (abs(aligned[i, 0]) > abs(aligned[i, 1]))

    def quantile(p):
        index = mp.mpf(p) * (len(rows) - 1)
        i = int(index)
        return [x[i] + (index-i)*(x[i+1]-x[i]) for x in map(sorted, zip(*draws))]

    candidate = mp.matrix([[-y + mp.mpf(".1"), x + mp.mpf(".02")] for x, y in ref.tolist()])
    return dict(load=list(ref), phi=list(phi), matrix=list(tucker(ref, candidate)),
                lower=quantile(".025"), upper=quantile(".975"), congruence=congruence,
                primary=[mp.mpf(v)/len(rows) for v in primary])


data = json.load(sys.stdin)
mp.dps = 100
low = calculate(data)
mp.dps = 150
high = calculate(data)
for key in high:
    for a, b in zip(low[key], high[key]):
        assert abs(a-b) <= abs(b)*mp.mpf("1e-30"), (key, a, b)
print(json.dumps({k: list(map(float, v)) for k, v in high.items()}))
