"""Check rotated ESEM inference using bordered information at 100 and 150 digits.

用 100 位和 150 位精度的加边信息矩阵核对 ESEM 旋转推断。
"""

import itertools
import json
from pathlib import Path
import subprocess

from mpmath import mp

models = [
    [[8, 1], [7, 0], [6, -1], [7, 2], [1, 5], [0, 6], [-1, 5], [2, 6], [4, -3]],
    [[8, 5, 0], [5, 6, 0], [6, 4, 0], [4, 7, 0], [6, 0, 4],
     [5, 0, 5], [7, 0, 3], [3, 0, 4], [4, -3, 5]],
]
# Distinct pairwise XORs give orthogonal products in the complete Hadamard design.
codes = [1, 2, 3, 4, 8, 12, 16, 32, 48, 64, 85, 106]
assert len({a ^ b for a, b in itertools.combinations(codes, 2)}) == 66


def reference(model, digits):
    mp.dps = digits
    raw = mp.matrix(model) / 8
    p, k, n = raw.rows, raw.cols, 512
    m = p - 1
    pairs = list(itertools.combinations(range(k), 2))

    def criterion(a):
        b = [[v**2 / sum(x**2 for x in row) for v in row] for row in a[:m, :].tolist()]
        if k == 3:
            return sum(x*y for _, x, y in b)
        return -sum(sum(v*v for v in col) - sum(col)**2/m for col in zip(*b))

    def turn(i, j, angle):
        t = mp.eye(k)
        t[i, i] = t[j, j] = mp.cos(angle)
        t[j, i] = mp.sin(angle)
        t[i, j] = -t[j, i]
        return t

    if k == 2:
        def loss(angle):
            return criterion(raw * turn(0, 1, angle))
        root = mp.findroot(lambda v: mp.diff(loss, v), 0)
        assert mp.diff(loss, root, 2) > 0
        a = raw * turn(0, 1, root)
    else:
        a = raw
        assert criterion(a) == 0
    sigma = a * a.T + mp.eye(p)
    assert mp.norm(sigma - raw * raw.T - mp.eye(p)) < mp.mpf("1e-80")
    prec = sigma**-1

    # No triangular anchors. Differentiate the criterion numerically, then
    # invert Fisher information bordered by the stationarity restrictions.
    q = p*(k+1)
    border = mp.zeros(q + len(pairs))
    derivatives = []
    shock = mp.zeros(q, k + p)
    for col in range(q):
        j, i = divmod(col, p)
        if j < k:
            d = mp.zeros(p, k)
            d[i, j] = 1
            for h, (u, v) in enumerate(pairs):
                def shifted(x, angle):
                    return criterion((a + x*d) * turn(u, v, angle))
                assert abs(mp.diff(shifted, (0, 0), (0, 1))) < mp.mpf("1e-80")
                cross = mp.diff(shifted, (0, 0), (1, 1))
                border[col, q+h] = border[q+h, col] = cross
            derivatives.append(d*a.T + a*d.T)
        else:
            unit = mp.eye(p)[:, i]
            derivatives.append(unit*unit.T)
    for i, d in enumerate(derivatives):
        w = prec * d * prec
        for j, e in enumerate(derivatives):
            border[i, j] = n * mp.fdot(w, e) / 2
        # The independent signs have excess kurtosis −2. Only same-shock
        # fourth cumulants remain after summing over the Hadamard rows.
        for j in range(k):
            shock[i, j] = (raw[:, j].T * w * raw[:, j])[0]
        for j in range(p):
            shock[i, k+j] = w[j, j]
    vcov = (border**-1)[:q, :q]
    meat = border[:q, :q] - n*shock*shock.T/2
    robust = vcov * meat * vcov.T
    return [list(a.T) + [mp.mpf(1)] * p,
            [mp.sqrt(vcov[i, i]) for i in range(q)],
            [mp.sqrt(robust[i, i]) for i in range(q)]]


def compare_r(target, actual, k):
    p = 9
    est, se, robust = target
    for j, (values, errors) in enumerate(zip(actual, [se, robust])):
        estimates, std = values
        orders = itertools.permutations(range(k))
        if k == 3:
            orders = [order for order in orders if order[0] == 0]
        def aligned(order):
            assigned = []
            for h in order:
                assigned.extend(list(range(h*8, h*8+8)) + [k*8+h])
            assigned.extend(range(k*p, (k+1)*p))
            return [float(abs(est[i]-estimates[r])) for i, r in enumerate(assigned)] + [
                float(abs(errors[i]-std[r])) for i, r in enumerate(assigned)]
        differences = min(map(aligned, orders), key=max)
        print(f"lavaan {k} factors, {['ML', 'MLR'][j]} max absolute difference", max(differences))
        assert max(differences) < 1e-4


here = Path(__file__).parent
r = json.loads(subprocess.check_output(["Rscript", "--vanilla", str(here/"esem.R")], text=True))
fixtures = []
assert len(models) == len(r)
for model, result in zip(models, r):
    low, high = reference(model, 100), reference(model, 150)
    for before, after in zip(low, high):
        for x, y in zip(before, after):
            assert abs(x-y) <= abs(y)*mp.mpf("1e-30")
    compare_r(high, result, len(model[0]))
    fixtures.append(dict(pattern=model, estimate=list(map(float, high[0])),
                         ml=list(map(float, high[1])), mlr=list(map(float, high[2]))))
assert json.loads((here/"esem.json").read_text()) == dict(codes=codes, cases=fixtures)
print("ESEM and bifactor ESEM estimates and standard errors verified at 100 and 150 digits.")
