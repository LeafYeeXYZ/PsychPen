"""Reference values for fixed designs, three-group comparisons and power.

固定设计、三组比较和统计功效的参考值。
"""

from itertools import combinations

from common import (
    diff,
    fit,
    fp,
    matrix,
    mean,
    record,
    sample,
    split,
    ss,
    total,
    tp,
    var,
)
from mpmath import mp


def contrasts(g):
    levels = sorted(set(g))
    return [[int(x == l) - int(x == levels[-1]) for x in g] for l in levels[:-1]]


def ftest(stat, d, e):
    return [stat, d, e, fp(stat, d, e)]


def compare(y, cols, additional):
    d = len(additional)
    e = len(y) - 1 - d - len(cols)
    full = fit(y, *cols, *additional)[3]
    return ftest((fit(y, *cols)[3] / full - 1) * e / d, d, e)


def tests():
    g, h, x, m, y, *_ = sample("NeuroCog")
    groups = split(x, g)
    record("ANOVA", compare(x, [], contrasts(g)), ["p"])
    averages = {k: mean(col) for k, col in zip(sorted(set(g)), groups)}
    record("Levene", compare([abs(v - averages[i]) for v, i in zip(x, g)], [], contrasts(g)), ["p"])
    w = [len(c) / var(c) for c in groups]
    mu = mp.fdot(w, list(map(mean, groups))) / sum(w)
    t = sum((1 - a / sum(w)) ** 2 / (len(c) - 1) for a, c in zip(w, groups))
    f = sum(a * (mean(c) - mu) ** 2 for a, c in zip(w, groups)) / (2 * (1 + t / 4))
    record("WelchANOVA", ftest(f, 2, 8 / (3 * t)), ["p"])
    growth = sample("VocabGrowth")
    n, k = len(growth[0]), len(growth)
    error = sum(ss(c) for c in growth) - k * ss(list(map(mean, zip(*growth))))
    f = n * ss(list(map(mean, growth))) * (n - 1) / error
    record("Repeated", [f, fp(f, k - 1, (n - 1) * (k - 1))], ["p"])
    for name, (a, b, z) in [("TwoWay", (g, h, x)), ("Jury", sample("MockJury"))]:
        u, v = contrasts(a), contrasts(b)
        blocks = [u, v, [[i * j for i, j in zip(c, d)] for c in u for d in v]]
        values = []
        for i, block in enumerate(blocks):
            other = [col for j, part in enumerate(blocks) if i != j for col in part]
            values.extend(compare(z, other, block)[::3])
        record(
            name,
            values,
            [
                k + "P"
                for k in (
                    ["group", "sex", "interaction"]
                    if name == "TwoWay"
                    else ["appearance", "crime", "interaction"]
                )
            ],
        )
    arm, pre, post = sample("anorexia")
    design = contrasts(arm)
    before = compare(total([pre, post]), [], design)
    change = diff(post, pre)
    b, inv, _, sse = fit(change, *design)
    df = len(arm) - len(b)
    time = b[0] ** 2 * df / (inv[0, 0] * sse)
    record(
        "MixedANOVA",
        before[::3] + [time, fp(time, 1, df)] + compare(change, [], design)[::3],
        ["groupP", "timeP", "interactionP"],
    )
    record("ANCOVA", compare(post, [pre], design), ["p"])
    for name, (group, *cols) in [("MANOVA", (g, x, m, y)), ("Grades", sample("AddHealth"))]:
        p = len(cols)
        q = len(set(group)) - 1
        s = min(p, q)
        d1 = p * q
        d2 = s * (len(group) - q - 1 - p + s)
        residuals = [fit(c, *contrasts(group))[2] for c in cols]
        E = matrix(p, lambda i, j: mp.fdot(residuals[i], residuals[j]))
        centered = [[v - mean_c for v in c] for c in cols for mean_c in [mean(c)]]
        T = matrix(p, lambda i, j: mp.fdot(centered[i], centered[j]))
        pillai = p - mp.fsum((T**-1 * E)[i, i] for i in range(p))
        record(name, [pillai, *ftest(pillai * d2 / ((s - pillai) * d1), d1, d2)], ["p"])


def posthoc():
    # Three independent normal means project to an isotropic two-dimensional plane.
    # Integrate the tail over one 30-degree sector of the six pairwise directions.
    def tail(q, df):
        if q == 0:
            return mp.one
        return (
            6
            / mp.pi
            * mp.quad(
                lambda u: (1 + q * q / (2 * df * mp.cos(u) ** 2)) ** (-df / 2), [0, mp.pi / 6]
            )
        )

    # Cross-check the angular integral by conditioning on an ordered pair of
    # extremes. The beta term is the chance that the third mean lies between them.
    def check(q, df, p):
        if q == 0:
            assert p == 1
            return
        a = df / 2
        factor = 6 * mp.gamma(a + mp.mpf(".5")) / (mp.sqrt(2 * mp.pi * df) * mp.gamma(a))

        def density(x):
            z = x**2 / (6 * df + 4 * x**2)
            between = mp.betainc(mp.mpf(".5"), a + mp.mpf(".5"), 0, z, regularized=True)
            return factor * (1 + x**2 / (2 * df)) ** (-a - mp.mpf(".5")) * between

        assert abs(mp.quad(density, [0, q]) + p - 1) < mp.mpf("1e-45")

    def critical(df):
        q = mp.findroot(lambda x: tail(x, df) - mp.mpf(".05"), (3, 4), tol=mp.mpf("1e-55"))
        assert q > 0
        check(q, df, mp.mpf(".05"))
        return q

    g, x = sample("Friendly")
    groups = split(x, g)
    df0 = mp.mpf(len(x) - 3)
    mse = sum(map(ss, groups)) / df0
    tcrit0 = critical(df0)
    t = []
    gh = []
    ps = []
    for a, b in combinations(groups, 2):
        n, m = len(a), len(b)
        u, v = var(a) / n, var(b) / m
        d = mean(a) - mean(b)
        s = mp.sqrt(mse * (n + m) / (2 * n * m))
        t.extend([d, s * tcrit0, tail(abs(d) / s, df0)])
        check(abs(d) / s, df0, t[-1])
        df = (u + v) ** 2 / (u * u / (n - 1) + v * v / (m - 1))
        s = mp.sqrt((u + v) / 2)
        q = abs(d) / s
        width = s * critical(df)
        gh.extend([d, df, q, tail(q, df), d - width, d + width])
        check(q, df, gh[-3])
        ps.append(tp(q / mp.sqrt(2), df))
    pairs = ["12", "13", "23"]
    record("Tukey", t, [v + i for i in pairs for v in ["halfWidth", "p"]])
    record("GamesHowell", gh, [v + i for i in pairs for v in ["p", "lo", "hi"]])
    ordered = sorted(ps)
    holm = [min(1, max((3 - j) * p for j, p in enumerate(ordered) if p <= x)) for x in ps]
    bh = [min(1, min(3 * p / (j + 1) for j, p in enumerate(ordered) if p >= x)) for x in ps]
    record("Adjustment", holm + bh, "all")


def power():
    a, b, *_ = sample("VocabGrowth")
    change = diff(b, a)
    effect2 = mean(change) ** 2 / var(change)
    # Square the two-sided noncentral t statistic to obtain a noncentral F.
    for n in range(2, 100):
        df = n - 1
        critical = mp.findroot(
            lambda x: fp(x * x, 1, df) - mp.mpf(".05"), (1, 2), tol=mp.mpf("1e-65"), maxsteps=60
        )
        t = df / (df + critical**2)
        mu = n * effect2 / 2
        prob = mp.exp(-mu)
        value = 0
        for k in range(1000):
            value += prob * mp.betainc(mp.mpf(df) / 2, k + mp.mpf(".5"), 0, t, regularized=True)
            prob *= mu / (k + 1)
            if k > mu and prob < mp.eps:
                break
        if value >= mp.mpf(".8"):
            record("Power", [n, value], "all")
            return
    raise ValueError("Sample size outside search range")
