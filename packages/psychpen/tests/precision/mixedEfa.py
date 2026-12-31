"""Check a mixed correlation matrix by integration and numerical differentiation.

用数值积分与数值微分复核混合相关矩阵。
"""

import json
import subprocess
from pathlib import Path

from mpmath import mp

sample = json.loads(Path(__file__).with_suffix(".json").read_text())
data = sample["columns"]
x, binary, y, ordered = data
table = [[list(zip(binary, ordered)).count((i, j)) for j in (-1, 2, 7)] for i in (1, 4)]
assert table == [[6, 4, 2], [2, 4, 6]] and len(binary) == 24


def standardize(values):
    centered = [v - mp.fsum(values) / len(values) for v in values]
    sd = mp.sqrt(mp.fdot(centered, centered) / len(values))
    return [v / sd for v in centered]


def polyserial(z, codes, cuts):
    def likelihood(r):
        sd = mp.sqrt(1 - r * r)

        def probability(t, k):
            return mp.ncdf((cuts[k + 1] - r * t) / sd) - mp.ncdf((cuts[k] - r * t) / sd)

        return mp.fsum(mp.log(probability(t, k)) for t, k in zip(z, codes))

    def score(r):
        return mp.diff(likelihood, r)

    root = mp.findroot(score, (0, mp.mpf("0.6")))
    assert abs(root) < 1 and abs(score(root)) < mp.mpf("1e-70")
    assert mp.diff(likelihood, root, 2) < 0
    return root


def reference(precision):
    mp.dps = precision
    a, b = standardize(x), standardize(y)
    h = mp.sqrt(2) * mp.erfinv(mp.mpf(1) / 3)

    # By symmetry the whole table is reproduced when its top-left cell is 6/24.
    def difference(r):
        slope = r / mp.sqrt(1 - r * r)
        return mp.quad(lambda u: mp.npdf(u) * mp.ncdf(slope * u), [h, mp.inf]) - mp.mpf(1) / 4

    rho = mp.findroot(difference, (mp.mpf("0.4"), mp.mpf("0.6")))
    assert abs(rho) < 1 and abs(difference(rho)) < mp.mpf("1e-70")
    result = mp.eye(4)
    result[0, 2] = result[2, 0] = mp.fdot(a, b) / len(a)
    result[1, 3] = result[3, 1] = rho
    for j, cuts in [(1, [0]), (3, [-h, h])]:
        levels = sorted(set(data[j]))
        codes = [levels.index(v) for v in data[j]]
        for i, z in [(0, a), (2, b)]:
            result[i, j] = result[j, i] = polyserial(z, codes, [-mp.inf, *cuts, mp.inf])
    mp.cholesky(result)
    return result


def sparse_reference(precision):
    mp.dps = precision
    rows = sample["sparse"]["counts"]
    n = sum(map(sum, rows))

    def quantile(count):
        return mp.sqrt(2) * mp.erfinv(2 * mp.mpf(count) / n - 1)

    xcuts = [quantile(sum(map(sum, rows[:i]))) for i in range(1, len(rows))]
    y = quantile(sum(a for a, _ in rows))

    def score(r):
        # Integrate the joint density over correlation to obtain the first column's CDF.
        cdf, derivative = [0], [0]
        for xcut in xcuts:
            def density(t):
                v = 1 - t*t
                return mp.exp(-(xcut*xcut - 2*t*xcut*y + y*y)/(2*v)) / (2*mp.pi*mp.sqrt(v))

            cdf.append(mp.ncdf(xcut)*mp.ncdf(y) + mp.quad(density, [0, r]))
            derivative.append(density(r))
        cdf.append(mp.ncdf(y))
        derivative.append(0)
        total = 0
        for i, (a, b) in enumerate(rows):
            p = cdf[i + 1] - cdf[i]
            q = mp.mpf(a + b) / n - p
            assert min(p, q) > 0
            total += (derivative[i + 1] - derivative[i]) * (a / p - b / q)
        return total

    rho = mp.findroot(score, (mp.mpf(".5"), mp.mpf(".6")))
    assert abs(score(rho)) < mp.mpf("1e-70") and abs(rho) < 1
    assert score(rho - mp.mpf(".001")) > 0 > score(rho + mp.mpf(".001"))
    return rho


def lavaan():
    script = """
    x <- as.numeric(commandArgs(TRUE))
    d <- as.data.frame(matrix(head(x, -8), ncol=4))
    r <- lavaan::lavCor(d, ordered=c("V2","V4"))
    cat(sprintf("%.17g", as.vector(r)))
    counts <- as.data.frame(as.table(matrix(tail(x, 8), ncol=2, byrow=TRUE)))
    sparse <- counts[rep(seq_len(nrow(counts)), counts$Freq), 1:2]
    cat(sprintf(" %.17g", lavaan::lavCor(sparse, ordered=names(sparse))[1,2]))
    """
    columns = data + sample["sparse"]["counts"]
    command = ["Rscript", "--vanilla", "-e", script, *(str(v) for col in columns for v in col)]
    return list(map(float, subprocess.check_output(command, text=True).split()))


low, high, r = reference(100), reference(150), lavaan()
assert len(r) == 17
for first, second in zip(low, high):
    assert abs(first - second) <= abs(second) * mp.mpf("1e-30")
for i in range(4):
    for j in range(i):
        gap = float(abs(high[i, j] - r[4 * i + j]))
        print(i, j, mp.nstr(high[i, j], 22), "lavaan absolute difference", gap)
assert sample["correlation"] == [[float(v) for v in row] for row in high.tolist()]

first, second = sparse_reference(100), sparse_reference(150)
assert abs(first - second) <= abs(second) * mp.mpf("1e-30")
assert sample["sparse"]["correlation"] == float(second)
print("Sparse polychoric", mp.nstr(second, 22), "lavaan absolute difference", float(abs(second - r[-1])))
