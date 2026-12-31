from itertools import combinations

from common import chi, fp, mean, normalp, quantile, record, sample, split, var, zcrit
from mpmath import mp


def additional_tests():
    groups, _, x, *_ = sample("NeuroCog")
    a = [v for v, g in zip(x, groups) if g == 1]
    b = [v for v, g in zip(x, groups) if g != 1]
    m, n = len(a), len(b)

    def ztest(name, estimate, null, se):
        z = (estimate - null) / se
        width = se * zcrit()
        record(
            name,
            [estimate, se, z, normalp(z), estimate - width, estimate + width],
            ["p", "lower", "upper"],
        )

    ztest("ZOne", mean(x), 20, 10 / mp.sqrt(len(x)))
    ztest("ZTwo", mean(a) - mean(b), 0, mp.sqrt(mp.mpf(100) / m + mp.mpf(144) / n))

    def limits(estimate, survival, center):
        # Dividing by the upper quantile gives the lower confidence limit.
        for tail in (mp.mpf(".025"), mp.mpf(".975")):
            q = mp.findroot(
                lambda v: survival(v) - tail,
                (mp.mpf(center) / 4, 4 * center),
                solver="bisect",
                maxsteps=mp.prec + 10,
            )
            yield estimate / q

    df = len(x) - 1
    ss = var(x) * df
    stat = ss / 100
    tail = chi(stat, df)
    record(
        "Variance",
        [var(x), stat, df, 2 * min(tail, 1 - tail), *limits(ss, lambda v: chi(v, df), df)],
        ["p", "lower", "upper"],
    )
    ratio = var(a) / var(b)
    u, v = m - 1, n - 1
    p = 2 * min(fp(ratio, u, v), fp(1 / ratio, v, u))
    record(
        "VarianceRatio",
        [ratio, ratio, u, v, p, *limits(ratio, lambda f: fp(f, u, v), 1)],
        ["p", "lower", "upper"],
    )

    med = quantile(x, ".5")
    samples = split(x, groups)
    above = mp.mpf(sum(t > med for t in x)) / len(x)
    stat = mp.fsum(
        (sum(t > med for t in group) - len(group) * above) ** 2
        / (len(group) * above * (1 - above))
        for group in samples
    )
    df = len(samples) - 1
    record("Mood", [med, stat, df, chi(stat, df)], ["p"])

    columns = sample("ADHD_df")[:3]
    assert all(t in (0, 1) for column in columns for t in column)
    # Express Cochran's Q through pairwise count differences and discordances.
    pairs = list(combinations(columns, 2))
    df = len(columns) - 1
    stat = df * mp.fsum((sum(c) - sum(d)) ** 2 for c, d in pairs) / sum(
        i != j for c, d in pairs for i, j in zip(c, d)
    )
    record("Cochran", [stat, df, chi(stat, df)], ["p"])

    # R uses the limiting two-sided Kolmogorov distribution for this sample.
    assert m * n >= 10000
    distance = max(
        abs(n * sum(i <= t for i in a) - m * sum(j <= t for j in b)) for t in set(x)
    ) / mp.mpf(m * n)
    q = mp.exp(-2 * distance**2 * m * n / (m + n))
    record("KS2", [distance, 1 - mp.jtheta(4, 0, q)], ["p"])
