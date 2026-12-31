"""Solve the BFI retention example independently at 100 and 150 digits and compare with R.

以 100 位和 150 位精度独立求解 BFI 因子保留示例并与 R 对照。
"""

import csv
import subprocess
from pathlib import Path

from mpmath import mp

tests = Path(__file__).resolve().parents[1]
items = ["N1", "N2", "N3", "N4", "E1", "E2", "E3", "E4"]
p, n = len(items), 150


def minres(r, k):
    # Use N1 and E3 as anchors for a triangular loading pattern.
    free = [(i, j) for i in range(p) for j in range(k)
            if not ((i == 0 and j > 0) or (i == 6 and j > 1))]

    def pattern(x):
        a = mp.zeros(p, k)
        for key, value in zip(free, x):
            a[key] = value
        return a

    def gradient(*x):
        a = pattern(x)
        delta = a * a.T - r
        g = (delta - mp.diag([delta[i, i] for i in range(p)])) * a
        return [g[key] for key in free]

    if k == 1:
        initial = [[x] for x in [.2, .2, .4, .6, .6, .9, -.4, -.5]]
    elif k == 2:
        initial = [[.8, 0], [.8, 0], [.7, 0], [.6, .3], [.1, .7], [.2, .8], [-.1, -.5], [-.1, -.6]]
    else:
        initial = [[.8, 0, 0], [.8, 0, 0], [.7, 0, .3], [.3, .3, .6],
                   [-.2, .6, .3], [.2, .7, .4], [.1, -.6, 0], [.1, -.7, .1]]
    root = mp.findroot(gradient, [initial[i][j] for i, j in free], tol=mp.mpf("1e-75"))
    assert max(map(abs, gradient(*root))) < mp.mpf("1e-60")
    mp.cholesky(mp.jacobian(gradient, root))
    a = pattern(root)
    assert all(0 < mp.norm(a[i, :])**2 < mp.mpf(".995") for i in range(p))
    return a


def varimax(a):
    # Maximize column variance of squared, normalized loadings on the orthogonal group.
    k = a.cols
    unit = mp.diag([1 / mp.norm(a[i, :]) for i in range(p)]) * a
    pairs = [(i, j) for i in range(k) for j in range(i)]

    def rotation(z):
        h = mp.eye(k)
        for (i, j), v in zip(pairs, z):
            h[i, j], h[j, i] = v, -v
        return h * h.T**-1

    def loss(*z):
        squares = (unit * rotation(z)).apply(lambda x: x * x)
        return -mp.norm((mp.eye(p) - mp.ones(p) / p) * squares)**2

    orders = [list(map(int, row)) for row in mp.eye(len(pairs)).tolist()]

    def gradient(*z):
        return [mp.diff(loss, z, order) for order in orders]

    root = mp.findroot(gradient, [0] * len(pairs), tol=mp.mpf("1e-75"))
    assert max(map(abs, gradient(*root))) < mp.mpf("1e-60")
    mp.cholesky(mp.jacobian(gradient, root))
    return a * rotation(root)


def reference(digits):
    mp.dps = digits
    with (tests.parent / "benchmarks/datasets/bfi.csv").open() as stream:
        rows = [
            [int(row[v]) for v in items]
            for row in csv.DictReader(stream) if all(row[v] for v in items)
        ]
    x = mp.matrix(rows[:n])
    sums = x.T * mp.ones(n, 1)
    cross = x.T * x - sums * sums.T / n
    scale = mp.diag([1 / mp.sqrt(cross[i, i]) for i in range(p)])
    r = scale * cross * scale
    eigen, vectors = mp.eigsy(r)
    roots = list(eigen)[::-1]
    partial = []
    for k in range(p):
        u = vectors[:, p - k:]
        residual = r - u * mp.diag(list(eigen)[p - k:]) * u.T if k else r
        d = mp.diag([1 / mp.sqrt(residual[i, i]) for i in range(p)])
        partial.append(mp.norm(d * residual * d - mp.eye(p))**2 / (p * (p - 1)))
    ekc = [max(1, (1 + mp.sqrt(mp.mpf(p) / n))**2 * sum(roots[j:]) / (p - j)) for j in range(p)]
    vss = []
    for k in [1, 2, 3]:
        a = minres(r, k)
        if k > 1:
            a = varimax(a)
        for complexity in range(1, min(k, 2) + 1):
            simple = a.copy()
            for i in range(p):
                for j in sorted(range(k), key=lambda j: -abs(a[i, j]))[complexity:]:
                    simple[i, j] = 0
            vss.append(1 - mp.norm(r - simple * simple.T)**2 / mp.norm(r)**2)
    assert partial.index(min(partial)) == 2
    assert vss[1] > max(vss[0], vss[3]) and vss[4] > vss[2]
    assert next(i for i in range(p) if roots[i] <= ekc[i]) == 2
    return partial + ekc + vss


low, high = reference(100), reference(150)
for a, b in zip(low, high):
    assert abs(a - b) <= abs(b) * mp.mpf("1e-30")
print("Reference", list(map(float, high)))
command = ["Rscript", "--vanilla", str(tests / "retentionReference.R")]
r = list(map(float, subprocess.check_output(command, text=True).split()))
assert r[:4] == [2, 2, 2, 3]
matched = high[1:4] + high[p:]
assert len(r) == len(matched) + 4
errors = [float(abs(x - y)) for x, y in zip(r[4:], matched)]
assert max(errors[:-5]) < 1e-12
print("R absolute differences for MAP, EKC and default psych::VSS", errors)
