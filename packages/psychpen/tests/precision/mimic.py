"""Independent checks of MIMIC paths and uniform DIF tests at 100 and 150 digits.

以 100 位和 150 位精度独立核验 MIMIC 路径与一致性 DIF 检验。
"""

import csv
import itertools
import json
import subprocess
from pathlib import Path

from mpmath import mp

sample = Path(__file__).resolve().parents[2] / "benchmarks/datasets/HS1939.csv"


def interval(b, se, standardized, error):
    w = mp.sqrt(2) * mp.erfinv(mp.mpf("0.95")) * se
    width = w * error / se
    return [
        b,
        se,
        b / se,
        mp.erfc(abs(b / se) / mp.sqrt(2)),
        b - w,
        b + w,
        standardized,
        error,
        standardized - width,
        standardized + width,
    ]


def test(chi):
    return [chi, mp.erfc(mp.sqrt(chi / 2))]


def gaussian():
    with sample.open() as stream:
        x = mp.matrix(
            [[float(row[k]) for k in ("x4", "x5", "x6", "x1")] for row in csv.DictReader(stream)]
        )
    n = x.rows
    for j in range(4):
        x[:, j] -= mp.ones(n, 1) * (mp.fsum(x[:, j]) / n)
    s = x.T * x / n
    inverse = s**-1
    obs = [x[i, :].T for i in range(n)]
    saturated = mp.fsum(mp.fdot(v, inverse * v) ** 2 - 4 for v in obs) / (2 * n)

    # Reverse the regression: x1 loads on a unit factor and has a residual
    # covariance with x5. Zero covariance removes the direct effect.
    def sigma(z):
        psi = mp.diag(list(z[4:8, :]))
        if len(z) == 9:
            psi[1, 3] = psi[3, 1] = z[8]
        load = z[:4, :]
        return load * load.T + psi

    def score(z, empirical):
        w = sigma(z) ** -1
        g = w * empirical * w - w
        return mp.matrix(
            [*(g * z[:4, :]), *[g[i, i] / 2 for i in range(4)], *([g[1, 3]] if len(z) == 9 else [])]
        )

    def solve(dif):
        start = [1, 1, 0.92, 0.47, 0.37, 0.48, 0.35, 1.14] + ([-0.1] if dif else [])
        root = mp.findroot(lambda *x: score(mp.matrix(x), s), start, tol=mp.mpf("1e-80"))
        assert max(map(abs, score(root, s))) < mp.mpf("1e-65")
        fitted = sigma(root)
        mp.cholesky(fitted - root[:4, :] * root[:4, :].T)

        def information(m):
            h = -n * mp.jacobian(lambda *x: score(mp.matrix(x), m), root)
            mp.cholesky(h)
            return h**-1

        bread = information(s)
        meat = mp.zeros(len(root))
        for row in obs:
            u = score(root, row * row.T)
            meat += u * u.T
        trace = saturated - mp.fdot(bread, meat)
        discrepancy = n * (mp.log(mp.det(fitted) / mp.det(s)) + mp.fdot(fitted**-1, s) - 4)
        return root, discrepancy, trace, information(fitted), bread * meat * bread

    z, raw, trace, expected, robust = solve(True)
    _, restricted, trace0, _, _ = solve(False)
    assert restricted > raw > 0 and trace0 > trace > 0

    def coefficients(*z):
        return [z[0] * z[3] / (z[3] ** 2 + z[7]), z[8] / z[7]]

    def gradients(*z):
        b, d = coefficients(*z)
        sd = mp.sqrt(z[3] ** 2 + z[7])
        return [b, d, z[3] / sd, d * sd / mp.sqrt(z[1] ** 2 + z[5])]

    derivative = mp.jacobian(gradients, z)
    beta, direct = coefficients(*z)
    sd = mp.sqrt(sigma(z)[3, 3])

    def results(cov, scale, correction):
        v = derivative * cov * derivative.T
        return {
            "effect": interval(beta, mp.sqrt(v[0, 0]), z[3] / sd, mp.sqrt(v[2, 2])),
            "dif": interval(
                direct, mp.sqrt(v[1, 1]), direct * sd / mp.sqrt(sigma(z)[1, 1]), mp.sqrt(v[3, 3])
            ),
            "fit": test(raw / scale),
            "difference": test((restricted - raw) / correction),
        }

    return {"ML": results(expected, 1, 1), "MLR": results(robust, trace, trace0 - trace)}


def binary():
    # Exact sign symmetry makes each threshold zero. At x = +/-1 the
    # probit slope depends only on the proportion matching the sign of x.
    cells = []
    for a, b, c in itertools.product((-1, 1), repeat=3):
        for x in (-1, 0, 1):
            count = 24 + 5 * a * c + 4 * b * (a + c) + x * (4 * (a + c) + b)
            cells.append((count, x, a, b, c))
    n = sum(t[0] for t in cells)
    v = mp.fsum(count * x * x for count, x, *_ in cells) / n
    signs = [mp.mpf(k) / 24 for k in (4, 5, 4)]
    tetra = [mp.sin(mp.pi * r / 2) for r in signs]
    prob = [(1 + mp.mpf(k) / 24) / 2 for k in (4, 1, 4)]
    quantiles = [mp.sqrt(2) * mp.erfinv(2 * p - 1) for p in prob]

    def cross(t, v):
        return t * v / mp.sqrt(1 + t * t * v)

    mixed = [cross(t, v) for t in quantiles]
    sample = mp.matrix([v, *tetra, *mixed])
    gamma = mp.zeros(7)
    for count, x, a, b, c in cells:
        dv = x * x - v
        influence = [dv]
        for r, product in zip(signs, (a * b, a * c, b * c)):
            influence.append((product - r) * mp.pi / 2 * mp.cos(mp.pi * r / 2))
        for y, t, p in zip((a, b, c), quantiles, prob):
            dt = x * x * (int(x == y) - p) / (v * mp.npdf(t))
            influence.append(mp.diff(lambda h: cross(t + h * dt, v + h * dv), 0))
        u = mp.matrix(influence)
        gamma += count * u * u.T / n
    weights = mp.diag([1 / gamma[i, i] for i in range(7)])
    beta = mixed[0] / v
    psi = tetra[1] - beta**2 * v
    lb = (tetra[0] - beta * mixed[1]) / psi
    direct = mixed[1] / v - lb * beta
    assert psi > 0 and 1 - lb**2 * psi - mixed[1] ** 2 / v > 0

    def predicted(v, beta, psi, lb, lc, d=0):
        var = psi + v * beta**2
        ab = lb * var + v * beta * d
        return mp.matrix([v, ab, lc * var, lc * ab, v * beta, v * (lb * beta + d), lc * v * beta])

    full = [v, beta, psi, lb, 1, direct]
    assert max(map(abs, sample - predicted(*full))) < mp.mpf("1e-70")
    j = mp.jacobian(predicted, full)
    h = j.T * weights * j
    mp.cholesky(h)
    sensitivity = h**-1 * j.T * weights
    cov = sensitivity * gamma * sensitivity.T * n**2 / (n - 1) ** 3

    def gradient(v, beta, psi, lb, lc):
        var = psi + v * beta**2
        j = mp.matrix(
            [
                [1, 0, 0, 0, 0],
                [beta**2 * lb, 2 * v * beta * lb, lb, var, 0],
                [beta**2 * lc, 2 * v * beta * lc, lc, 0, var],
                [beta**2 * lc * lb, 2 * v * beta * lc * lb, lc * lb, lc * var, lb * var],
                [beta, v, 0, 0, 0],
                [beta * lb, v * lb, 0, beta * v, 0],
                [beta * lc, v * lc, 0, 0, beta * v],
            ]
        )
        return j.T * weights * (predicted(v, beta, psi, lb, lc) - sample)

    null = mp.findroot(gradient, full[:-1], tol=mp.mpf("1e-80"))
    assert null[0] > 0 and null[2] > 0
    assert (null[2] + null[0] * null[1] ** 2) * max(1, null[3] ** 2, null[4] ** 2) < 1
    assert max(map(abs, gradient(*null))) < mp.mpf("1e-60")
    mp.cholesky(mp.jacobian(gradient, null))
    residual = predicted(*null) - sample
    raw = (n - 1) * mp.fdot(residual, weights * residual)
    # Express the single restriction in the free model's tangent space.
    mapping = (j.T * j) ** -1 * j.T * mp.jacobian(predicted, null)
    contrast = mp.lu_solve(mapping[:-1, :].T, -mapping[5, :].T)
    vector = mp.matrix([*contrast, 1])
    variance = sensitivity * gamma * sensitivity.T
    scale = mp.fdot(vector, variance * vector) / mp.fdot(vector, h**-1 * vector)
    assert scale > 0
    standardized = mp.jacobian(
        lambda v, b, psi, lb, lc, d: [b * mp.sqrt(v / (psi + v * b * b)), d * mp.sqrt(v)], full
    )
    scaled = standardized * cov * standardized.T
    return {
        "effect": interval(
            beta, mp.sqrt(cov[1, 1]), beta * mp.sqrt(v / tetra[1]), mp.sqrt(scaled[0, 0])
        ),
        "dif": interval(direct, mp.sqrt(cov[5, 5]), direct * mp.sqrt(v), mp.sqrt(scaled[1, 1])),
        "fit": test(0),
        "difference": test(raw / scale),
    }


def reference(digits):
    mp.dps = digits
    return {**gaussian(), "WLSMV": binary()}


def lavaan():
    script = """
    suppressPackageStartupMessages(library(lavaan))
    data <- read.csv(commandArgs(TRUE)[1])
    x <- expand.grid(x4=c(-1,1), x5=c(-1,1), x6=c(-1,1), x1=-1:1)
    counts <- with(x, 24+5*x4*x6+4*x5*(x4+x6)+x1*(4*(x4+x6)+x5))
    binary <- x[rep(seq_len(nrow(x)), counts),]
    run <- function(est) {
      ord <- est == "WLSMV"
      fit <- function(dif) {
        syntax <- "F =~ x4+x5+x6; F ~ x1"
        if (dif) syntax <- paste0(syntax, "; x5 ~ x1")
        sem(syntax, if (ord) binary else data, estimator=est,
            ordered=if (ord) c("x4","x5","x6") else NULL, meanstructure=TRUE,
            fixed.x=FALSE, conditional.x=FALSE, auto.cov.y=FALSE)
      }
      free <- fit(TRUE)
      null <- fit(FALSE)
      stopifnot(lavInspect(free,"converged"), lavInspect(null,"converged"))
      if (ord) {
        # The polyserial sample covariance can already differ before fitting the SEM.
        q <- qnorm(25/48)
        exact <- q*(2/3)/sqrt(1+q^2*(2/3))
        cross <- lavInspect(free, "sampstat")$cov["x5","x1"]
        message("WLSMV lavaan x5 by x1 covariance absolute difference ", abs(cross-exact))
      }
      diff <- lavTestLRT(free, null)
      param <- parameterEstimates(free, standardized=TRUE)
      std <- standardizedSolution(free)
      params <- function(lhs) {
        row <- param[param$lhs==lhs & param$op=="~", ]
        scale <- std[std$lhs==lhs & std$op=="~", ]
        c(unlist(row[c("est","se","z","pvalue","ci.lower","ci.upper","std.all")]),
          unlist(scale[c("se", "ci.lower", "ci.upper")]))
      }
      stats <- if (est=="ML") c("chisq","pvalue") else c("chisq.scaled","pvalue.scaled")
      list(effect=params("F"), dif=params("x5"), fit=unname(fitMeasures(free, stats)),
           difference=unlist(diff[2,c("Chisq diff","Pr(>Chisq)")]))
    }
    cat(jsonlite::toJSON(list(ML=run("ML"),MLR=run("MLR"),WLSMV=run("WLSMV")),digits=NA))
    """
    return json.loads(
        subprocess.check_output(["Rscript", "--vanilla", "-e", script, str(sample)], text=True)
    )


if __name__ == "__main__":
    low, high = reference(100), reference(150)
    expected = json.loads(Path(__file__).with_suffix(".json").read_text())
    r = lavaan()
    assert high.keys() == low.keys() == expected.keys() == r.keys()
    for estimator, fields in high.items():
        for key, values in fields.items():
            assert list(map(float, values)) == expected[estimator][key]
            assert len(values) == len(low[estimator][key]) == len(r[estimator][key])
            for a, b in zip(values, low[estimator][key]):
                assert abs(a - b) <= abs(a) * mp.mpf("1e-30")
            gaps = [float(abs(a - b)) for a, b in zip(values, r[estimator][key])]
            print(estimator, key, "lavaan absolute differences", *gaps)
