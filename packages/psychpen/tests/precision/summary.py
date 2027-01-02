"""Reproduce the summary.test.ts constants at two precisions and compare with base R."""

from subprocess import check_output

from mpmath import mp


def reference(precision):
    mp.dps = precision
    tail = mp.mpf(1) / 40
    z = mp.sqrt(2) * mp.erfinv(1 - 2 * tail)

    def quantile(survival, target):
        lo, hi = mp.mpf(0), mp.mpf(100)
        for _ in range(4 * precision):
            mid = (lo + hi) / 2
            if survival(mid) < target:
                hi = mid
            else:
                lo = mid
        return (lo + hi) / 2

    def t_survival(t, df):
        return mp.betainc(df / 2, mp.mpf("0.5"), 0, df / (df + t**2), regularized=True)

    def test(mean, variance, df=None):
        se = mp.sqrt(variance)
        stat = (mean - mp.mpf("0.5")) / se
        if df is None:
            p, width = 2 * mp.ncdf(-abs(stat)), se * z
        else:
            p = t_survival(stat, df)
            width = se * quantile(lambda t: t_survival(t, df), 2 * tail)
        return [stat, p, mean - width, mean + width]

    a, b = mp.mpf(1), mp.mpf(2) / 3
    welch_df = (a + b) ** 2 / (a**2 / 4 + b**2 / 6)
    pooled = mp.mpf(48) / 10
    yield test(5, a, 4)
    yield test(1, pooled * (mp.mpf(1) / 5 + mp.mpf(1) / 7), 10)
    yield [welch_df, *test(1, a + b, welch_df)]
    yield test(2, mp.mpf(7) / 5, 4)
    yield test(5, mp.mpf(4) / 5)
    yield test(1, mp.mpf(4) / 5 + mp.mpf(9) / 7)
    # Independent groups have sizes 5, 7 and 4, within-group SS 20, 28 and 10.
    between = mp.mpf(5 * 7 + 4 * 5 + 4 * 7 * 4) / 16
    f = (between / 2) / (mp.mpf(58) / 13)
    yield [f, (1 + 2 * f / 13) ** (-mp.mpf(13) / 2), between / (between + 58)]
    weights = [1 / a, 1 / b, mp.mpf(6) / 5]
    total = sum(weights)
    u, v, w = weights
    correction = sum((1 - weight / total) ** 2 / df for weight, df in zip(weights, [4, 6, 3]))
    df = 8 / (3 * correction)
    f = (u * v + u * w + 4 * v * w) / total / 2 / (1 + correction / 4)
    yield [f, df, (1 + 2 * f / df) ** (-df / 2)]
    r = 7 / mp.sqrt(440)
    t = r * mp.sqrt(3 / (1 - r**2))
    yield [t, t_survival(t, 3), *(mp.tanh(mp.atanh(r) + i * z / mp.sqrt(2)) for i in [-1, 1])]

    def chi_upper(x):
        return mp.exp(-x / 2) * (1 + x / 2)

    yield [20 / quantile(chi_upper, p) for p in [tail, 1 - tail]]
    # Invert the binomial score test directly.
    yield [mp.findroot(lambda p: (7 - 19 * p) ** 2 - 19 * p * (1 - p) * z**2, x)
           for x in [0, 1]]


r = check_output(["Rscript", "--vanilla", "-e", """
x <- c(2, 4, 5, 6, 8)
y <- 1:7
z <- c(4, 5, 7, 8)
paired <- c(1, 3, 2, 7, 2)
emit <- function(...) cat(sprintf("%.17g", c(...)), "\\n")
test <- function(v) emit(v$statistic, v$p.value, v$conf.int)
test(t.test(x, mu=.5))
test(t.test(x, y, var.equal=TRUE, mu=.5))
welch <- t.test(x, y, mu=.5)
emit(welch$parameter, welch$statistic, welch$p.value, welch$conf.int)
test(t.test(x, paired, paired=TRUE, mu=.5))
normal <- function(m, se) {
    z <- (m - .5)/se
    emit(z, 2*pnorm(-abs(z)), m + qnorm(c(.025, .975))*se)
}
normal(mean(x), 2/sqrt(5))
normal(mean(x)-mean(y), sqrt(4/5+9/7))
value <- c(x, y, z)
group <- factor(rep(1:3, c(5,7,4)))
fit <- summary(lm(value ~ group))
ordinary <- oneway.test(value ~ group, var.equal=TRUE)
emit(ordinary$statistic, ordinary$p.value, fit$r.squared)
robust <- oneway.test(value ~ group)
emit(robust$statistic, robust$parameter[2], robust$p.value)
test(cor.test(x, paired))
emit(4*var(x)/qchisq(c(.975,.025),4))
emit(prop.test(7,19,correct=FALSE)$conf.int)
"""], text=True)
rows = [list(map(float, line.split())) for line in r.splitlines()]
low_rows, high_rows = list(reference(100)), list(reference(150))
assert len(low_rows) == len(high_rows) == len(rows)
for low, high, base in zip(low_rows, high_rows, rows):
    assert len(low) == len(high) == len(base)
    for x, y, v in zip(low, high, base):
        assert abs(x - y) < mp.mpf("1e-45")
        assert abs(v - y) <= mp.mpf("1e-12") * max(1, abs(y)), (v, y)
    print([float(v) for v in high])
