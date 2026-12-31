"""Reference values for counts, descriptive statistics, correlations and tail probabilities.

频数、描述统计量、相关系数和尾部概率的参考值。
"""

from collections import Counter
from itertools import combinations
from math import comb

from common import (
    chi,
    cor,
    diff,
    fit,
    mean,
    normalp,
    quantile,
    ranks,
    record,
    sample,
    split,
    ss,
    tcrit,
    ties,
    tp,
    var,
    zcrit,
)
from mpmath import mp


def binomial(x, n, p):
    # Enumerate masses with integer weights, including all equally likely outcomes.
    a, b = p.as_integer_ratio()
    weights = [comb(n, i) * a**i * (b - a)**(n - i) for i in range(n + 1)]
    prob = mp.mpf(sum(w for w in weights if w <= weights[x])) / b**n

    def lower(k):
        lo, hi = mp.mpf(0), mp.mpf(1)
        for _ in range(mp.prec):
            mid = (lo + hi) / 2
            if mp.betainc(k, n - k + 1, 0, mid, regularized=True) < mp.mpf(".025"):
                lo = mid
            else:
                hi = mid
        return (lo + hi) / 2

    return [mp.mpf(x) / n, prob, lower(x), 1 - lower(n - x)]


def counts():
    _, v = sample("Vocab")
    c = Counter(v)
    record(
        "Describe",
        [
            mean(v),
            mp.sqrt(var(v)),
            quantile(v, ".5"),
            quantile(v, ".25"),
            quantile(v, ".75"),
            min(c),
            max(c),
            len(c),
            c.most_common(1)[0][0],
        ],
    )

    # Enumerate every partition of the ordered distinct scores into three intervals.
    def group(keys):
        n = sum(c[i] for i in keys)
        m = sum(i * c[i] for i in keys) / n
        return n, m, sum(c[i] * (i - m) ** 2 for i in keys)

    s = sorted(c)
    groups = min(
        ([group(s[:i]), group(s[i:j]), group(s[j:])] for i, j in combinations(range(1, len(s)), 2)),
        key=lambda t: sum(u[2] for u in t),
    )
    record("KMeans", [u[0] for u in groups] + [u[1] for u in groups])
    male, yes, x = sample("VerbAgg")
    a, b, m = [quantile(x, t) for t in (".25", ".75", ".5")]
    inside = [i for i in x if a - 3 * (b - a) / 2 <= i <= b + 3 * (b - a) / 2]
    record("Box", [min(inside), a, m, b, max(inside), len(x) - len(inside)])
    q = []
    for p in [".01", ".5", ".99"]:
        q.extend(
            [
                mp.sqrt(2) * mp.erfinv(2 * mp.mpf(p) - 1),
                (quantile(x, p) - mean(x)) / mp.sqrt(var(x)),
            ]
        )
    record("QQ", q, ["z1", "z50", "z99"])
    # Two-sided conditional exact test. Count tables using integer multiplicities.
    n = len(yes)
    u = int(sum(yes))
    v = int(sum(male))
    mass = [comb(u, k) * comb(n - u, v - k) for k in range(min(u, v) + 1)]
    observed = mass[int(mp.fdot(yes, male))]
    fisher = mp.mpf(sum(t for t in mass if t <= observed)) / sum(mass)
    record("Fisher", [fisher])
    phi = cor(male, yes)
    stat = n * phi**2
    record("Phi", [phi, stat, chi(stat, 1), fisher], ["p"])
    g, h, *_ = sample("NeuroCog")
    n = len(g)
    sizes = Counter(g)
    record("Binomial", binomial(int(sum(h)), n, 0.6), ["lower", "upper"])
    sex = Counter(h)
    f = sum(mp.mpf(3 * k - n) ** 2 / (3 * n) for k in sizes.values())
    table = Counter(zip(g, h))
    z = sum(
        mp.mpf(n * table[i, j] - k * l) ** 2 / (n * k * l)
        for i, k in sizes.items()
        for j, l in sex.items()
    )
    for name, t in [("Frequency", f), ("Independence", z)]:
        record(name, [t, 2, chi(t, 2), mp.sqrt(t / n)], ["p"])
    a, b = sample("schizophrenia2")
    off = Counter(diff(a, b))
    u, v = off[1], off[-1]
    n = u + v
    z = mp.mpf(max(0, abs(u - v) - 1)) ** 2 / n
    record(
        "McNemar",
        [z, chi(z, 1), min(1, mp.mpf(2) * sum(comb(n, j) for j in range(min(u, v) + 1)) / 2**n)],
        ["p"],
    )


def tests():
    g, _, x, *_ = sample("NeuroCog")
    a = [v for v, i in zip(x, g) if i == 1]
    b = [v for v, i in zip(x, g) if i != 1]
    act, verbal, math, age, gender = sample("sat.act")
    growth = sample("VocabGrowth")

    def test(name, delta, se, df):
        t = delta / se
        w = tcrit(df) * se
        center = delta + 20 if name == "OneSample" else delta
        record(name, [t, df, tp(t, df), center - w, center + w], ["p", "lower", "upper"])

    for name, y, null in [("OneSample", act, 20), ("Paired", diff(growth[1], growth[0]), 0)]:
        test(name, mean(y) - null, mp.sqrt(var(y) / len(y)), len(y) - 1)
    n, m = len(a), len(b)
    u, v = var(a) / n, var(b) / m
    test(
        "Student",
        mean(a) - mean(b),
        mp.sqrt((ss(a) + ss(b)) / (n + m - 2) * (n + m) / (n * m)),
        n + m - 2,
    )
    test(
        "Welch",
        mean(a) - mean(b),
        mp.sqrt(u + v),
        (u + v) ** 2 / (u * u / (n - 1) + v * v / (m - 1)),
    )
    U = sum(ranks(a + b)[:n]) - n * (n + 1) // 2
    s = mp.sqrt(mp.mpf(m * n) / 12 * (m + n + 1 - mp.mpf(ties(a + b)) / ((n + m) * (n + m - 1))))
    record("MannWhitney", [U, normalp((abs(U - mp.mpf(n * m) / 2) - mp.mpf(".5")) / s)], ["p"])
    vals = [y for y in diff(*sample("WordMemory")) if y]
    positives = sum(v > 0 for v in vals)
    signs = [positives, len(vals) - positives, len(sample("WordMemory")[0]) - len(vals)]
    record("Sign", signs + binomial(positives, len(vals), 0.5), ["lower", "upper"])
    rank = [int(2 * i) for i in ranks(list(map(abs, vals)))]
    pos = sum(i for i, y in zip(rank, vals) if y > 0)
    sums = [0]
    for r in rank:
        sums += [i + r for i in sums]
    record(
        "Wilcoxon",
        [
            mp.mpf(pos) / 2,
            min(1, mp.mpf(2) * sum(i <= min(pos, sum(rank) - pos) for i in sums) / len(sums)),
        ],
    )
    n = len(x)
    h = 12 * sum(sum(gr) ** 2 / len(gr) for gr in split(ranks(x), g)) / (n * (n + 1)) - 3 * (n + 1)
    h /= 1 - mp.mpf(ties(x)) / (n**3 - n)
    record("Kruskal", [h, chi(h, 2)], ["p"])
    rows = list(zip(*growth))
    n = len(rows)
    k = len(growth)
    f = (
        sum((sum(col) - mp.mpf(n * (k + 1)) / 2) ** 2 for col in zip(*map(ranks, rows)))
        * 12
        / (n * k * (k + 1) - mp.mpf(sum(map(ties, rows))) / (k - 1))
    )
    record("Friedman", [f, chi(f, k - 1)], ["p"])
    n = len(act)
    mu = mean(act)
    scale = mp.sqrt(ss(act) / n)
    moments = []
    for power, mult in [(3, 6), (4, 24)]:
        value = mean([((v - mu) / scale) ** power for v in act]) - (3 if power == 4 else 0)
        z = value / mp.sqrt(mp.mpf(mult) / n)
        moments.extend([value, z, normalp(z)])
    record("Moments", moments, ["skewP", "kurtP"])
    cdf = [mp.ncdf((v - mu) / mp.sqrt(var(act))) for v in sorted(act)]
    D = max(max((i + 1) / mp.mpf(n) - q, q - i / mp.mpf(n)) for i, q in enumerate(cdf))
    # Dallal-Wilkinson approximation for large n and p < .1 (nortest::lillie.test).
    scaled = D * (mp.mpf(n) / 100) ** mp.mpf(".49") * mp.sqrt(mp.mpf("102.78019"))
    approx = mp.exp(
        scaled * (mp.mpf("2.99587") - mp.mpf("7.01256") * scaled)
        - mp.mpf(".122119")
        + mp.mpf(".0974598")
        + mp.mpf(".0167997")
    )
    assert n > 100 and approx < mp.mpf(".1")
    record("Lilliefors", [D, approx], "all")

    def correlation(name, r, d):
        t = r * mp.sqrt(d / (1 - r * r))
        limits = [mp.tanh(mp.atanh(r) + sign * zcrit() / mp.sqrt(d - 1)) for sign in [-1, 1]]
        record(name, [r, t, tp(t, d), *limits], ["p", "lower", "upper"])

    _, binary, speed, *_ = sample("NeuroCog")
    correlation("PointBiserial", cor(speed, binary), len(speed) - 2)

    # Concordance is the ratio of rank-sum variation to its tie-adjusted maximum.
    raters = sample("sleep_disorder_df")
    subjects = len(raters[0])
    center = mp.mpf(subjects + 1) / 2
    centered = [[v - center for v in ranks(col)] for col in raters]
    w = sum(sum(row)**2 for row in zip(*centered)) / (
        len(raters) * sum(v**2 for col in centered for v in col)
    )
    stat = w * len(raters) * (subjects - 1)
    record("KendallW", [w, stat, subjects - 1, chi(stat, subjects - 1)], ["p"])

    for suffix, (u, v) in [("", (verbal, math)), ("Large", sample("Vocab"))]:
        d = len(u) - 2
        correlation("Pearson" + suffix, cor(u, v), d)
        r = cor(ranks(u), ranks(v))
        record("Spearman" + suffix, [r, tp(r * mp.sqrt(d / (1 - r * r)), d)], ["p"])
    correlation("Partial", cor(fit(verbal, age, act)[2], fit(math, age, act)[2]), n - 4)
    groups = split(verbal, gender)
    r, s = [cor(i, j) for i, j in zip(groups, split(math, gender))]
    z = (mp.atanh(r) - mp.atanh(s)) / mp.sqrt(sum(mp.mpf(1) / (len(i) - 3) for i in groups))
    record("CompareR", [r, s, r - s, z, normalp(z)], ["p"])


def foundational():
    _, _, x, y, *_ = sample("NeuroCog")
    n = len(x)
    mu, sd = mean(x), mp.sqrt(var(x))
    se = sd / mp.sqrt(n)
    margin = tcrit(n - 1) * se
    center = quantile(x, ".5")
    scale = mp.sqrt(ss(x) / n)
    record("Extended", [
        se, mu - margin, mu + margin, quantile(x, ".75") - quantile(x, ".25"),
        sd / mu, quantile([abs(t-center) for t in x], ".5"),
        mean([((t-mu)/scale)**3 for t in x]), mean([((t-mu)/scale)**4 for t in x])-3,
        quantile(x, ".9"), 100 * mp.mpf(sum(t <= 40 for t in x)) / n,
    ], ["lower", "upper"])

    # Count concordance directly, independent of the rank tree.
    score = sum(mp.sign((x[i]-x[j])*(y[i]-y[j])) for i, j in combinations(range(n), 2))
    def terms(col):
        sizes = Counter(col).values()
        return [sum(t*(t-1)*fn(t) for t in sizes) for fn in (lambda t: 1, lambda t: 2*t+5, lambda t: t-2)]
    a, b, c = terms(x)
    d, e, f = terms(y)
    pairs = mp.mpf(n*(n-1))
    tau = 2 * score / mp.sqrt((pairs-a)*(pairs-d))
    variance = (pairs*(2*n+5)-b-e)/18 + a*d/(2*pairs) + c*f/(9*pairs*(n-2))
    record("Kendall", [tau, normalp(score / mp.sqrt(variance))], ["p"])

    male, yes, _ = sample("VerbAgg")
    groups = [[t for t, g in zip(yes, male) if g == level] for level in (0, 1)]
    n, m = map(mp.mpf, map(len, groups))
    u, v = map(mean, groups)
    delta = u - v
    correction = min(abs(delta), (1/n + 1/m)/2)
    pooled = mean(yes)
    stat = (abs(delta)-correction)**2 / (pooled*(1-pooled)*(1/n+1/m))
    margin = correction + zcrit()*mp.sqrt(u*(1-u)/n + v*(1-v)/m)
    record("Proportions", [delta, stat, chi(stat, 1), delta-margin, delta+margin], ["p","lower","upper"])


def normality():
    # Evaluate the specified large-sample approximations, not exact null probabilities.
    # Royston AS R94, as in R stats swilk.c. Coefficients are decimal inputs.
    def poly(x, coeffs):
        return mp.polyval(list(map(mp.mpf, coeffs.split()))[::-1], x)

    act = sorted(sample("sat.act")[0])
    n = len(act)
    t = 1 / mp.sqrt(n)
    scores = [
        mp.sqrt(2) * mp.erfinv(2 * (i + mp.mpf(".625")) / (n + mp.mpf(".25")) - 1)
        for i in range(n // 2)
    ]
    norm = mp.sqrt(2 * mp.fdot(scores, scores))
    a = scores[0] / norm - poly(t, "0 .221157 -.147981 -2.07119 4.434685 -2.706056")
    b = scores[1] / norm - poly(t, "0 .042981 -.293762 -1.752461 5.682633 -3.582633")
    scale = mp.sqrt((mp.mpf(".5") - a * a - b * b) / mp.fdot(scores[2:], scores[2:]))
    weights = [a, b] + [s * scale for s in scores[2:]]
    w = mp.fdot(weights, [act[i] - act[-i - 1] for i in range(len(weights))]) ** 2 / ss(act)
    m = poly(mp.log(n), "-1.5861 -.31082 -.083751 .0038915")
    sigma = mp.exp(poly(mp.log(n), "-.4803 -.082676 .0030302"))
    record("Shapiro", [w, mp.ncdf((m - mp.log1p(-w)) / sigma)], "all")
