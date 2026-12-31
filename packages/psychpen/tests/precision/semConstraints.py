"""Check ML and MLR loading constraints at 100 and 150 digits and compare with lavaan.

以 100 位和 150 位精度复核 ML 和 MLR 的载荷约束检验，并与 lavaan 对照。
"""

import csv
import json
import subprocess
from pathlib import Path

from mpmath import mp

sample = Path(__file__).resolve().parents[2] / "benchmarks/datasets/HS1939.csv"


def reference(digits):
    mp.dps = digits
    with sample.open() as stream:
        data = mp.matrix([
            [float(row[k]) for k in ("x4", "x5", "x6", "x1")]
            for row in csv.DictReader(stream)
        ])
    n = data.rows
    for j in range(4):
        data[:, j] -= mp.ones(n, 1) * (mp.fsum(data[:, j]) / n)
    S = data.T * data / n
    obs = [data[i, :].T for i in range(n)]
    inv = S**-1
    saturated = mp.fsum(mp.fdot(x, inv * x) ** 2 - 4 for x in obs) / (2 * n)

    # Estimate all loadings with factor variance 1, then transform to marker scaling.
    def sigma(z):
        loadings = z[:4, :]
        return loadings * loadings.T + mp.diag(list(z[4:, :]))

    def score(z, empirical=S):
        w = sigma(z) ** -1
        g = w * empirical * w - w
        return mp.matrix([*(g * z[:4, :]), *[g[i, i] / 2 for i in range(4)]])

    def info(z, empirical):
        return -n * mp.jacobian(lambda *x: score(mp.matrix(x), empirical), z)

    def solve(equal):
        # Duplicating one coordinate imposes equality without a penalty.
        indices = [0, 1, 1, 2, 3, 4, 5, 6] if equal else range(8)
        transform = mp.eye(max(indices) + 1)
        A = mp.matrix([list(transform[i, :]) for i in indices])

        def gradient(*x):
            return A.T * score(A * mp.matrix(x))

        start = [1, 1, 0.47, 0.37, 0.48, 0.35, 1.14]
        if not equal:
            start.insert(2, 0.92)
        root = mp.findroot(gradient, start, tol=mp.mpf("1e-80"))
        assert max(map(abs, gradient(*root))) < mp.mpf("1e-60")
        z = A * root
        assert min(z) > 0
        fitted = sigma(z)
        mp.cholesky(fitted)
        h = A.T * info(z, S) * A
        mp.cholesky(h)
        bread = h**-1
        meat = mp.zeros(len(root))
        for x in obs:
            u = A.T * score(z, x * x.T)
            meat += u * u.T
        trace = saturated - mp.fdot(bread, meat)
        raw = n * (mp.log(mp.det(fitted) / mp.det(S)) + mp.fdot(fitted**-1, S) - 4)
        fisher = info(z, fitted)
        mp.cholesky(fisher)
        return z, raw, trace, A * (A.T * fisher * A) ** -1 * A.T, A * bread * meat * bread * A.T

    z, raw, tr, expected, robust = solve(False)
    y, restricted, tr0, expected0, robust0 = solve(True)
    u = n * score(y)
    lm = mp.fdot(u, info(y, sigma(y)) ** -1 * u)
    assert tr0 > tr > 0 and restricted > raw > 0

    def chi(x):
        return [x, mp.erfc(mp.sqrt(x / 2))]

    def infer(v, v0, scale, scale0):
        a, b = z[1] / z[0], z[2] / z[0]
        J = mp.jacobian(lambda m, x, y, *_: [x * y / m**2, (x - y) / m], z)
        cov = J * v * J.T
        se = mp.sqrt(cov[0, 0])
        width = se * mp.sqrt(2) * mp.erfinv(mp.mpf(".95"))
        d = mp.jacobian(lambda m, x, *_: [x / m], y)
        return {
            "loading": [y[1] / y[0], mp.sqrt((d * v0 * d.T)[0, 0])],
            "product": [a * b, se, a * b - width, a * b + width],
            "wald": chi((a - b) ** 2 / cov[1, 1]),
            "fit": [raw / scale, restricted / scale0],
            "difference": chi((restricted - raw) / (3 * scale0 - 2 * scale)),
        }

    return {
        "ML": {**infer(expected, expected0, 1, 1), "score": chi(lm)},
        "MLR": infer(robust, robust0, tr / 2, tr0 / 3),
    }


def lavaan():
    output = subprocess.check_output(
        ["Rscript", "--vanilla", "-e", """
        suppressPackageStartupMessages(library(lavaan))
        d <- read.csv(commandArgs(TRUE)[1])
        run <- function(est) {
          free <- cfa('F =~ x4 + a*x5 + b*x6 + x1
                       product := a*b', d, estimator=est)
          equal <- cfa('F =~ x4 + a*x5 + a*x6 + x1', d, estimator=est)
          load <- parameterEstimates(equal)
          prod <- parameterEstimates(free)
          w <- lavTestWald(free, 'a == b')
          diff <- lavTestLRT(free, equal)
          stat <- if (est == 'ML') 'chisq' else 'chisq.scaled'
          out <- list(loading=unlist(load[2,c('est','se')]),
                      product=unlist(prod[prod$op==':=',c('est','se','ci.lower','ci.upper')]),
                      wald=c(w$stat, w$p.value),
                      fit=c(fitMeasures(free, stat), fitMeasures(equal, stat)),
                      difference=unlist(diff[2,c('Chisq diff','Pr(>Chisq)')]))
          if (est == 'ML') out$score <- unlist(lavTestScore(equal)$test[1,c('X2','p.value')])
          out
        }
        cat(jsonlite::toJSON(list(ML=run('ML'),MLR=run('MLR')),digits=NA))
        """, str(sample)],
        text=True,
    )
    return json.loads(output)


if __name__ == "__main__":
    low, high = reference(100), reference(150)
    saved = json.loads(Path(__file__).with_suffix(".json").read_text())
    r = lavaan()
    assert low.keys() == high.keys() == saved.keys() == r.keys()
    passed = total = 0
    for estimator, fields in high.items():
        assert fields.keys() == low[estimator].keys() == saved[estimator].keys() == r[estimator].keys()
        for key, values in fields.items():
            assert list(map(float, values)) == saved[estimator][key]
            assert len(values) == len(low[estimator][key]) == len(r[estimator][key])
            for a, b in zip(values, low[estimator][key]):
                assert abs(a - b) <= abs(a) * mp.mpf("1e-30")
            gaps = [float(abs(a - b)) for a, b in zip(values, r[estimator][key])]
            print(estimator, key, "lavaan absolute differences", *gaps)
            passed += sum(gap <= max(1, abs(a)) * mp.mpf("1e-12") for a, gap in zip(values, gaps))
            total += len(values)
    print(f"{total} references verified at 100 and 150 digits. R within tolerance for {passed}/{total}.")
