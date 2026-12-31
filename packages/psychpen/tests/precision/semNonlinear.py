"""Check a constrained mediation model against conditional regressions and lavaan.

以条件回归和 lavaan 验证带非线性约束的中介模型。
"""

import csv
import json
import subprocess
from pathlib import Path

from mpmath import mp

sample = Path(__file__).resolve().parents[2] / "benchmarks/datasets/HS1939.csv"


def reference(digits, *, linearized=False, near=False):
    mp.dps = digits
    names = ("x6", "x5", "x9") if near else ("x5", "x6", "x7")
    with sample.open() as stream:
        data = mp.matrix([
            [float(row[k]) for k in names]
            for row in csv.DictReader(stream)
        ])
    n = data.rows
    for j in range(3):
        data[:, j] -= mp.ones(n, 1) * (mp.fsum(data[:, j]) / n)
    s = data.T * data / n

    # X, M - aX and Y - b(M + aX) are independent Gaussian disturbances.
    def score(a, b, u, v, w, d=s):
        xx, xm, xy = d[0, 0], d[0, 1], d[0, 2]
        mm, my, yy = d[1, 1], d[1, 2], d[2, 2]
        zz = mm + 2 * a * xm + a**2 * xx
        zy = my + a * xy
        return mp.matrix([
            (xm - a * xx) / v + b * (xy - b * (xm + a * xx)) / w,
            (zy - b * zz) / w,
            (xx - u) / (2 * u**2),
            (mm - 2 * a * xm + a**2 * xx - v) / (2 * v**2),
            (yy - 2 * b * zy + b**2 * zz - w) / (2 * w**2),
        ])

    start = [.85, .12, 1.2, .65, 1] if near else [.61, .076, 1.66, .58, 1.17]
    root = mp.findroot(score, start, tol=mp.mpf("1e-80"))
    assert max(map(abs, score(*root))) < mp.mpf("1e-60")
    a, b, u, v, w = root
    assert min(u, v, w) > 0
    raw = n * mp.log(u * v * w / mp.det(s))
    transform = mp.matrix([[1, 0, 0], [a, 1, 0], [2 * a * b, b, 1]])
    model = transform * mp.diag([u, v, w]) * transform.T
    expected = -n * mp.jacobian(lambda *z: score(*z, d=model), root)
    observed = -n * mp.jacobian(score, root)
    if linearized:
        # At fixed estimates, omit the second derivative of the constraint to
        # isolate the influence of curvature on robust SEs and test scaling.
        adjustment = -n * (s[0, 2] - b * (s[0, 1] + a * s[0, 0])) / w
        observed[0, 1] -= adjustment
        observed[1, 0] -= adjustment
    mp.cholesky(expected)
    mp.cholesky(observed)
    inv = s**-1
    meat = mp.zeros(5)
    trace = 0
    for i in range(n):
        x = data[i, :].T
        g = score(*root, d=x * x.T)
        meat += g * g.T
        trace += mp.fdot(x, inv * x) ** 2
    robust = observed**-1
    scale = (trace / n - 3) / 2 - mp.fdot(robust, meat)
    assert scale > 0 and raw > 0
    gradient = mp.matrix([b, a, 0, 0, 0])

    def inference(cov, chi):
        se = mp.sqrt(mp.fdot(gradient, cov * gradient))
        margin = 2 * se * mp.sqrt(2) * mp.erfinv(mp.mpf(".95"))
        return {
            "paths": [a, mp.sqrt(cov[0, 0]), b, mp.sqrt(cov[1, 1]), a * b, se],
            "total": [2 * a * b, 2 * se, 2 * a * b - margin, 2 * a * b + margin],
            "fit": [chi, mp.erfc(mp.sqrt(chi / 2))],
        }

    return {
        "ML": inference(expected**-1, raw),
        "MLR": inference(robust * meat * robust, raw / scale),
    }


def lavaan():
    output = subprocess.check_output(
        ["Rscript", "--vanilla", "-e", """
        suppressPackageStartupMessages(library(lavaan))
        d <- read.csv(commandArgs(TRUE)[1])
        run <- function(est) {
          fit <- sem('x6 ~ a*x5
                      x7 ~ b*x6 + c*x5
                      c == a*b
                      total := c + a*b', d, estimator=est, fixed.x=FALSE)
          stopifnot(lavInspect(fit, "converged"), fitMeasures(fit,"df")==1)
          p <- parameterEstimates(fit)
          stat <- if(est=="ML") c("chisq","pvalue") else c("chisq.scaled","pvalue.scaled")
          list(paths=as.vector(t(p[1:3,c("est","se")])),
               total=unlist(p[p$op==":=",c("est","se","ci.lower","ci.upper")]),
               fit=unname(fitMeasures(fit,stat)))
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
    near = saved.pop("near")
    near_low, near_high = [reference(d, near=True) for d in (100, 150)]
    for estimator, target in near.items():
        assert list(map(float, near_high[estimator]["fit"])) == target
        for a, b in zip(near_low[estimator]["fit"], near_high[estimator]["fit"]):
            assert abs(a - b) <= abs(b) * mp.mpf("1e-30")
    print(f"{sum(map(len, near.values()))} near-exact fit references verified at 100 and 150 digits.")
    assert low.keys() == high.keys() == saved.keys() == r.keys()
    passed = total = 0
    for estimator, fields in high.items():
        for key, values in fields.items():
            assert list(map(float, values)) == saved[estimator][key]
            assert len(values) == len(low[estimator][key]) == len(r[estimator][key])
            for a, b in zip(values, low[estimator][key]):
                assert abs(a - b) <= abs(a) * mp.mpf("1e-30")
            gaps = [float(abs(a - b)) for a, b in zip(values, r[estimator][key])]
            print(estimator, key, "lavaan absolute differences", *gaps)
            passed += sum(gap <= max(1, abs(a)) * mp.mpf("1e-12") for a, gap in zip(values, gaps))
            total += len(values)
    linear = reference(100, linearized=True)["MLR"]
    for key in ("paths", "total", "fit"):
        gaps = [float(abs(a - b)) for a, b in zip(linear[key], r["MLR"][key])]
        print("MLR with linearized constraints", key, "lavaan absolute differences", *gaps)
    print(f"{total} references verified at 100 and 150 digits. R within tolerance for {passed}/{total}.")
