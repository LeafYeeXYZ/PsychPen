"""Independent references for the binary64 inputs written by data.R."""

import csv
import struct
import sys
from collections import Counter
from pathlib import Path

from mpmath import mp

folder = Path(sys.argv[1])
bench = {}
for row in csv.DictReader(Path("docs/package-accuracy.csv").read_text().splitlines()):
    if row["absDiffR"]:
        bench.setdefault(row["method"], {})[row["field"]] = float(row["psychpen"])
results = {}


def record(method, values, numeric=()):
    # Only compare like definitions. Fields not covered by this check stay empty.
    keys = bench[method]
    if not isinstance(values, dict):
        assert len(keys) == len(values), (method, keys, len(values))
        values = dict(zip(keys, values))
    for k, v in values.items():
        assert k in keys and (method, k) not in results, (method, k)
        if v is None:
            continue
        v = mp.mpf(v)
        assert mp.isfinite(v)
        results[method, k] = (
            "numeric"
            if (numeric == "all" or k in numeric)
            and not (k == "df" and method in ("CFA", "CFAml", "FIML", "WLSMV"))
            else "direct",
            v,
        )


def sample(name):
    b = (folder / (name + ".bin")).read_bytes()
    p = len((folder / (name + ".names")).read_text().splitlines())
    n = len(b) // (8 * p)
    return [list(map(mp.mpf, struct.unpack_from("<%dd" % n, b, i * n * 8))) for i in range(p)]


def mean(x):
    return mp.fsum(x) / len(x)


def ss(x):
    m = mean(x)
    return mp.fsum((a - m) ** 2 for a in x)


def var(x):
    return ss(x) / (len(x) - 1)


def cov(x, y):
    a, b = mean(x), mean(y)
    return mp.fdot((i - a, j - b) for i, j in zip(x, y)) / (len(x) - 1)


def cor(x, y):
    return cov(x, y) / mp.sqrt(var(x) * var(y))


def diff(x, y):
    return [a - b for a, b in zip(x, y)]


def total(cols):
    return list(map(mp.fsum, zip(*cols)))


def ranks(x):
    at = 0
    rank = {}
    for val, n in sorted(Counter(x).items()):
        rank[val] = at + mp.mpf(n + 1) / 2
        at += n
    return [rank[v] for v in x]


def quantile(x, p):
    s = sorted(x)
    i = (len(x) - 1) * mp.mpf(p)
    j = int(i)
    return s[j] + (i - j) * (s[min(j + 1, len(x) - 1)] - s[j])


def split(x, g):
    return [[a for a, b in zip(x, g) if b == k] for k in sorted(set(g))]


def normalp(z):
    return mp.erfc(abs(z) / mp.sqrt(2))


def zcrit():
    return mp.sqrt(2) * mp.erfinv(mp.mpf(".95"))


def chi(x, d):
    return mp.gammainc(mp.mpf(d) / 2, mp.mpf(x) / 2, mp.inf, regularized=True)


def fp(x, a, b):
    a, b = map(mp.mpf, (a, b))
    return mp.betainc(b / 2, a / 2, 0, b / (b + a * x), regularized=True)


def tp(t, d):
    return fp(t * t, 1, d)


def tcrit(d):
    return mp.findroot(lambda t: tp(t, d) - mp.mpf(".05"), (1.9, 2.4))


def matrix(p, fn):
    return mp.matrix([[fn(i, j) for j in range(p)] for i in range(p)])


def cross(cols):
    return matrix(len(cols), lambda i, j: mp.fdot(cols[i], cols[j]))


def fit(y, *cols):
    # The benchmark designs have full rank. Solve the normal equations at guard precision.
    design = [[1] * len(y), *cols]
    inv = cross(design) ** -1
    b = inv * mp.matrix([mp.fdot(c, y) for c in design])
    res = [a - mp.fdot(b, row) for a, row in zip(y, zip(*design))]
    return b, inv, res, mp.fdot(res, res)


def se(V):
    return [mp.sqrt(V[i, i]) for i in range(V.rows)]


def ties(x):
    return sum(t**3 - t for t in Counter(x).values())


def newton(fn, start):
    root = mp.findroot(fn, tuple(start), tol=mp.mpf("1e-82"), maxsteps=30)
    assert max(map(abs, fn(*root))) < mp.mpf("1e-60")
    return root
