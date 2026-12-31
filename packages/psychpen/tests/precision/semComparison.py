"""Check nested model comparisons from the marginal distributions and joint counts.

根据边际分布与联合频数核验嵌套模型差异检验。
"""

import csv
import subprocess
from pathlib import Path

from mpmath import mp


sample = Path(__file__).resolve().parents[2] / "benchmarks/datasets/bfi.csv"


def columns(names):
    with sample.open() as source:
        return list(
            zip(
                *[
                    [int(row[k]) for k in names]
                    for row in csv.DictReader(source)
                    if all(row[k] for k in names)
                ]
            )
        )


def likelihood():
    # At independence the Gaussian discrepancy is a log determinant ratio.
    # For MLR subtract the two univariate fourth moments from Mardia's kurtosis.
    x, y = columns(["N3", "E2"])
    n = len(x)

    def standardize(v):
        mean = mp.fsum(v) / n
        z = [t - mean for t in v]
        sd = mp.sqrt(mp.fdot(z, z) / n)
        return [t / sd for t in z]

    x, y = map(standardize, (x, y))
    r = mp.fdot(x, y) / n
    chi = -n * mp.log1p(-r * r)
    scale = mp.fsum(
        ((u * u + v * v - 2 * r * u * v) / (1 - r * r)) ** 2 - u**4 - v**4 for u, v in zip(x, y)
    ) / (2 * n)
    assert abs(r) < 1 and scale > 0
    return chi, mp.erfc(mp.sqrt(chi / 2)), chi / scale, mp.erfc(mp.sqrt(chi / (2 * scale)))


def ordinal():
    # Delta thresholds do not affect the correlations. Only the two fixed
    # margins enter the difference, with eigenvalues 1 +/- phi.
    _, x, y, _ = columns(["N1", "N2", "N3", "N4"])
    n = len(x)
    a, b = [mp.mpf(sum(v <= 3 for v in col)) / n for col in (x, y)]
    both = mp.mpf(sum(i <= 3 and j <= 3 for i, j in zip(x, y))) / n
    phi = (both - a * b) / mp.sqrt(a * b * (1 - a) * (1 - b))

    def marginal(p):
        t = mp.sqrt(2) * mp.erfinv(2 * p - 1)
        return (n - 1) * (t * mp.npdf(t)) ** 2 / (p * (1 - p))

    chi = 2 + (marginal(a) + marginal(b) - 2) / mp.sqrt(1 + phi**2)
    return chi, mp.exp(-chi / 2)


def reference(digits):
    mp.dps = digits
    return [*likelihood(), *ordinal()]


def lavaan():
    output = subprocess.check_output(
        [
            "Rscript",
            "--vanilla",
            "-e",
            """
        options(digits=17)
        suppressPackageStartupMessages(library(lavaan))
        d <- read.csv(commandArgs(TRUE)[1])
        diff <- function(a, b) {
          t <- lavTestLRT(a, b)
          cat(unlist(t[2, c("Chisq diff", "Pr(>Chisq)")]), " ")
        }
        xy <- na.omit(d[c("N3","E2")])
        for (est in c("ML", "MLR")) {
          diff(sem("N3 ~~ E2", xy, estimator=est), sem("N3 ~~ 0*E2", xy, estimator=est))
        }
        x <- as.data.frame(1 * (na.omit(d[paste0("N",1:4)]) > 3))
        fit <- function(s) cfa(s, x, estimator="WLSMV", ordered=names(x))
        diff(fit("N =~ N1 + N2 + N3 + N4"),
             fit("N =~ N1 + N2 + N3 + N4; N2|0*t1; N3|0*t1"))
        """,
            str(sample),
        ],
        text=True,
    )
    return list(map(float, output.split()))


low, high, r = reference(100), reference(150), lavaan()
assert len(low) == len(high) == len(r) == 6
for lo, hi, other in zip(low, high, r):
    assert abs(lo - hi) <= abs(hi) * mp.mpf("1e-30")
    print(mp.nstr(hi, 22), "lavaan absolute difference", float(abs(hi - other)))
