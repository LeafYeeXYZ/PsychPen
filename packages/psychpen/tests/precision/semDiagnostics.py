"""Verify one-at-a-time releases at a known constrained ML solution.

在已知的约束最大似然解处复核逐项释放检验。
"""

import subprocess

from mpmath import mp


def reference(digits, triple=False):
    mp.dps = digits
    # W(S − Σ)W has zero diagonal, zero sum and zero combined row sum for
    # the tied loadings, so all free parameters are stationary.
    fitted = mp.ones(4) + mp.diag([1, 2, 1, 2])
    if triple:
        g = mp.matrix([[0, 0, 0, 0], [0, 0, 1, 2], [0, 1, 0, -3], [0, 2, -3, 0]]) / 40
        releases = ("F=~b", "F=~c", "F=~d")
    else:
        g = mp.matrix([[0, 0, 0, 1], [0, 0, 1, 1], [0, 1, 0, -3], [1, 1, -3, 0]]) / 40
        releases = ("b~~d", "F=~d", "F=~c")
    sample = fitted + fitted * g * fitted
    mp.cholesky(sample)
    result = [*sample, (sample[1, 3] - fitted[1, 3]) / mp.sqrt(sample[1, 1] * sample[3, 3])]
    root = [1, 1, 1, 2, 1, 2, 0]

    for release in releases:
        def covariance(a, phi, x, y, z, w, change):
            load = mp.matrix([1, a, a, a if triple else 1])
            if release.startswith("F=~"):
                load["abcd".index(release[-1])] += change
            psi = mp.diag([x, y, z, w])
            if release == "b~~d":
                psi[1, 3] = psi[3, 1] = change
            return phi * load * load.T + psi

        def loss(data, *args):
            sigma = covariance(*args)
            return 100 * (mp.log(mp.det(sigma)) + mp.fdot(data, sigma**-1))

        def gradient(data, *args):
            orders = [list(map(int, row)) for row in mp.eye(len(args)).tolist()]
            return mp.matrix([mp.diff(lambda *v: loss(data, *v), args, row) for row in orders])

        score = -gradient(sample, *root)
        assert max(map(abs, score[:-1, :])) < mp.mpf("1e-70")
        observed = mp.jacobian(lambda *v: gradient(sample, *v), root)
        mp.cholesky(observed[:-1, :-1])
        expected = mp.jacobian(lambda *v: gradient(fitted, *v), root)
        mp.cholesky(expected)
        change = mp.lu_solve(expected, score)
        chi = mp.fdot(score, change)
        if triple or release == "F=~c":
            result += [chi, mp.erfc(mp.sqrt(chi / 2))]
        else:
            scale = 2 if release == "b~~d" else mp.sqrt(fitted[3, 3])
            result += [chi, change[6], change[6] / scale, mp.erfc(mp.sqrt(chi / 2))]
    return result


def lavaan(covariance, triple):
    script = """
    suppressPackageStartupMessages(library(lavaan))
    vars <- letters[1:4]
    args <- commandArgs(TRUE)
    S <- matrix(as.numeric(args[-1]), 4, dimnames=list(vars, vars))
    if (args[1] == 'triple') {
        for (item in vars[-1]) {
            others <- setdiff(vars[-1], item)
            # Free the selected loading while keeping the other two equal.
            model <- sprintf("F =~ a + Lb*b + Lc*c + Ld*d; L%s == L%s; L%s == L%s",
                             item, others[1], others[1], others[2])
            fit <- cfa(model, sample.cov=S, sample.nobs=200, sample.cov.rescale=FALSE)
            test <- lavTestScore(fit, release=1)$uni
            cat(sprintf("%.17g ", c(test$X2, test$p.value)))
        }
        quit()
    }
    fit <- cfa("F =~ a + eq*b + eq*c + 1*d", sample.cov=S, sample.nobs=200,
               sample.cov.rescale=FALSE)
    mi <- modindices(fit)
    row <- function(lhs) {
      item <- mi[mi$lhs==lhs & mi$rhs=="d", ]
      c(item$mi, item$epc, item$sepc.all, pchisq(item$mi, 1, lower.tail=FALSE))
    }
    test <- lavTestScore(fit)$uni
    cat(sprintf("%.17g", c(row("b"), row("F"), test$X2, test$p.value)))
    """
    command = ["Rscript", "--vanilla", "-e", script, "triple" if triple else "pair", *map(str, covariance)]
    return list(map(float, subprocess.check_output(command, text=True).split()))


for triple in (False, True):
    low = reference(100, triple)
    high = reference(150, triple)
    for a, b in zip(low, high):
        assert abs(a - b) <= abs(b) * mp.mpf("1e-30")
    print(list(map(float, high)))
    r = lavaan(map(float, high[:16]), triple)
    assert len(r) == len(high[17:])
    print("lavaan absolute differences", *[float(abs(x - y)) for x, y in zip(r, high[17:])])
