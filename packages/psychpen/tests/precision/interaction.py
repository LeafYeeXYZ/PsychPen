"""Check product indicators and moderated mediation against exact moments and lavaan.

用精确总体矩和 lavaan 复核乘积指标及有调节的中介效应。
"""

import json
import subprocess
from collections import defaultdict
from pathlib import Path

from mpmath import mp


def product(a, b):
    # Each key represents a product of independent signs. Equal factors cancel.
    result = defaultdict(float)
    for i, x in a.items():
        for j, y in b.items():
            result[i ^ j] += x * y
    return result


def moments(second):
    # All coefficients are dyadic. The nonconstant sign products form an
    # orthonormal basis over the complete factorial design.
    x, w = {1: 1}, {2: 1}
    m = {1: 0.5, 2: 0.25, 4: 0.75}
    if not second:
        m[3] = 0.5
    y = defaultdict(float, {1: 0.25, 2: 0.25, 8: 0.75})
    for i, value in m.items():
        y[i] += 0.5 * value
        if second and i != 2:
            y[i ^ 2] += 0.5 * value
    xs = [{1: v, 16 << j: 0.5} for j, v in enumerate([1, 0.75, 1.25])]
    ws = [w | {128 << j: 0.5} for j in range(3)]
    ms = [m | {1024 << j: 0.5} for j in range(3)] if second else [m]
    ps = [product(a, b) for a, b in zip(ms if second else xs, ws)]
    for entry in ps:
        entry.pop(0, None)
    columns = xs + ws + ps + ms + [y]
    pairs = [product(a, b) for a in columns for b in columns]
    p = len(columns)
    sigma = mp.matrix(p)
    coefficients = defaultdict(lambda: mp.zeros(p * p, 1))
    for i, entry in enumerate(pairs):
        sigma[divmod(i, p)] = entry.pop(0, 0)
        for mask, value in entry.items():
            coefficients[mask][i] = value
    return sigma, mp.matrix([list(row) for row in coefficients.values()])


def reference(digits, second):
    mp.dps = digits
    n = 8192 if second else 1024
    sigma, fourth = moments(second)
    mp.cholesky(sigma)
    p = sigma.rows
    # Five structural variables in order X, W, product, M, Y.
    blocks = 4 if second else 3
    loadings = [[1, 0.75, 1.25], [1, 1, 1], [1, 1, 1] if second else [1, 0.75, 1.25]]
    if second:
        loadings.append([1, 1, 1])
    paths = [(4, 3), (4, 2), (3, 0)] if second else [(3, 0), (3, 2), (4, 3)]
    paths += [(3, 1), (4, 0), (4, 1)]
    covariances = [(1, 0), (2, 0), (2, 1)] + ([(3, 2)] if second else [])
    truth = [0.5] * 3 + [0.25] * 3 + [1, 1, 0.8125 if second else 1, 0.5625, 0.5625]
    truth += [0] * len(covariances)
    for j, block in enumerate(loadings):
        truth.extend(block[1:])
        if j == 2:
            truth.extend([0.53125] * 3 if second else [0.5625, 0.453125, 0.703125])
        else:
            truth.extend([0.25] * 3)

    def implied(values):
        z = iter(values)
        b = mp.eye(5)
        for i, j in paths:
            b[i, j] = -next(z)
        psi = mp.diag([next(z) for _ in range(5)])
        for i, j in covariances:
            psi[i, j] = psi[j, i] = next(z)
        a = mp.zeros(p, 5)
        theta = mp.zeros(p)
        for j in range(blocks):
            a[3 * j, j] = 1
            for k in [1, 2]:
                a[3 * j + k, j] = next(z)
            for k in range(3):
                theta[3 * j + k, 3 * j + k] = next(z)
        for j in range(blocks, 5):
            a[j + 2 * blocks, j] = 1
        h = a * (b**-1)
        return h * psi * h.T + theta

    # Exact fit maximizes the likelihood. Each covariance is at most
    # quadratic in any single parameter, so its symmetric difference is exact.
    assert implied(truth) == sigma
    inv = sigma**-1
    derivatives, weighted = [], []
    for i in range(len(truth)):
        plus, minus = truth[:], truth[:]
        plus[i] += 1
        minus[i] -= 1
        d = (implied(plus) - implied(minus)) / 2
        derivatives.append(list(d))
        weighted.append(list(inv * d * inv / 2))
    projection = mp.matrix(weighted)
    fisher = projection * mp.matrix(derivatives).T
    mp.cholesky(fisher)
    bread = fisher**-1
    influence = bread[:3, :] * projection * fourth.T
    robust = influence * influence.T / n

    def infer(vcov):
        def row(value, gradient):
            g = mp.matrix(gradient)
            se = mp.sqrt((g.T * vcov * g)[0])
            z = value / se
            margin = se * mp.sqrt(2) * mp.erfinv(mp.mpf("0.95"))
            return [value, se, z, mp.erfc(abs(z) / mp.sqrt(2)), value - margin, value + margin]

        rows = [row(0.5, [0, 1, 0]), row(0.25, [0, 0.5, 0.5])]
        for w in [-0.5, 0, 1.25]:
            slope = 0.5 + 0.5 * w
            rows.append(row(slope, [1, w, 0]))
            rows.append(row(slope * 0.5, [0.5, 0.5 * w, slope]))
        return rows

    return {"ML": infer(bread[:3, :3] / n), "MLR": infer(robust)}


def lavaan():
    return json.loads(subprocess.check_output(["Rscript", "--vanilla", "-e", """
        suppressPackageStartupMessages(library(lavaan))
        run <- function(second, estimator) {
          n <- if (second) 8192 else 1024
          s <- function(i) ifelse(bitwAnd(0:(n-1),2^i)>0,1,-1)
          x <- s(0)
          w <- s(1)
          m <- x/2+w/4+0.75*s(2)+if (second) 0 else x*w/2
          y <- m/2+x/4+w/4+0.75*s(3)+if (second) m*w/2 else 0
          d <- data.frame(x1=x+s(4)/2,x2=.75*x+s(5)/2,x3=1.25*x+s(6)/2,
                          w1=w+s(7)/2,w2=w+s(8)/2,w3=w+s(9)/2,
                          m1=m+s(10)/2,m2=m+s(11)/2,m3=m+s(12)/2,m=m,y=y)
          center <- function(x) x-mean(x)
          for (i in 1:3) {
            a <- d[[paste0(if (second) "m" else "x",i)]]
            d[[paste0("p",i)]] <- center(center(a)*center(d[[paste0("w",i)]]))
          }
          model <- paste("X =~ x1+x2+x3
                          W =~ w1+w2+w3
                          P =~ p1+p2+p3",
                          if (second) "M =~ m1+m2+m3
                                       M ~ b*X+W
                                       M ~~ P
                                       y ~ a*M+g*P+X+W" else
                                      "m ~ a*X+g*P+W
                                       y ~ b*m+X+W",
                          "idx := g*b
                           slo := a-0.5*g
                           ilo := slo*b
                           smid := a
                           imid := smid*b
                           shi := a+1.25*g
                           ihi := shi*b",sep="\n")
          fit <- sem(model, data=d, estimator=estimator)
          stopifnot(lavInspect(fit,"converged"),fitMeasures(fit,"df")==if(second)56 else 37)
          pe <- parameterEstimates(fit)
          pe <- pe[c(which(pe$label=="g"),which(pe$op==":=")),]
          as.matrix(pe[,c("est","se","z","pvalue","ci.lower","ci.upper")])
        }
        out <- lapply(c(FALSE,TRUE),function(flag) list(ML=run(flag,"ML"),MLR=run(flag,"MLR")))
        cat(jsonlite::toJSON(out,digits=NA))
    """], text=True))


if __name__ == "__main__":
    saved = json.loads(Path(__file__).with_suffix(".json").read_text())
    r = lavaan()
    for second in [False, True]:
        low, high = reference(100, second), reference(150, second)
        stage = "second" if second else "first"
        for estimator, rows in high.items():
            assert [list(map(float, row)) for row in rows] == saved[stage][estimator]
            actual = r[int(second)][estimator]
            assert len(rows) == len(actual) == 8 and all(len(v) == 6 for v in actual)
            errors = []
            for i, row in enumerate(rows):
                for j, x in enumerate(row):
                    assert abs(x - low[estimator][i][j]) <= abs(x) * mp.mpf("1e-30")
                    errors.append(abs(x - actual[i][j]) / max(1, abs(x)))
            passed = sum(err <= mp.mpf("1e-12") for err in errors)
            print(stage, estimator, f"lavaan within tolerance {passed}/{len(errors)},",
                  "largest scaled error", float(max(errors)))
