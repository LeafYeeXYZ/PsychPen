"""Run the expanded checks on the original binary64 data from the repository root.

在仓库根目录运行，使用原始双精度浮点数据执行扩展核验。
"""

import csv
import json
import re
import sys
from pathlib import Path
from collections import Counter
from itertools import combinations
from mpmath import mp

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "precision"))
from common import (
    folder,
    sample,
    fit,
    mean,
    var,
    ss,
    cor,
    diff,
    total,
    ranks,
    split,
    quantile,
    matrix,
    normalp,
    tp,
    fp,
    chi,
    tcrit,
    zcrit,
    se,
    results,
)
from reliability import alpha, items
from basic import tests as basic_tests
from mixed import tests as mixed_tests
from ordinal import tests as ordinal_tests
from anova import contrasts
from models import logits, profiles, factors
from latent import complete, incomplete
from multifactor import observed_roots


def ref(m, k):
    return results[m, k][1]


def sd(x):
    return mp.sqrt(var(x))


def flat(rows):
    return [x for row in rows for x in row]


def center(x):
    u = mean(x)
    return [v - u for v in x]


def groups(x, g):
    return [[v for v, t in zip(x, g) if t == i] for i in dict.fromkeys(g)]


def tied(x):
    return sum(n for n in Counter(x).values() if n > 1)


def basic():
    basic_tests()
    items()
    g, h, x, *_ = sample("NeuroCog")
    a = [v for i, v in zip(g, x) if i == 1]
    b = [v for i, v in zip(g, x) if i != 1]
    n, m = len(a), len(b)
    N = mp.mpf(len(g))
    act, verbal, math, _, gender = sample("sat.act")
    growth = sample("VocabGrowth")
    u, v = growth[1], growth[0]
    ed, vocab = sample("Vocab")
    yield "Describe", [sum(vocab), var(vocab), max(vocab) - min(vocab), len(vocab)]
    ns = [g.count(i) for i in dict.fromkeys(g)]
    # The goodness-of-fit callback uses the insertion order of the frequency map.
    yield "Frequency", [N / 3] * 3 + [(t - N / 3) / mp.sqrt(N / 3) for t in ns] + [N]
    r, c = [g.count(i) for i in sorted(set(g))], [h.count(i) for i in (0, 1)]
    yield "Independence", [i * j / N for i in r for j in c] + r + c + [N]

    def r2(k):
        t = ref(k, "t")
        return t * t / (t * t + ref(k, "df"))

    yield (
        "OneSample",
        [
            mean(act),
            sd(act),
            sd(act) / mp.sqrt(len(act)),
            (mean(act) - 20) / sd(act),
            r2("OneSample"),
        ],
    )
    d = diff(u, v)
    yield (
        "Paired",
        [
            mean(u),
            mean(v),
            sd(u),
            sd(v),
            mean(d),
            sd(d),
            sd(d) / mp.sqrt(len(u)),
            mean(d) / sd(d),
            r2("Paired"),
        ],
    )
    pooled = mp.sqrt((ss(a) + ss(b)) / (n + m - 2))
    for k in ["Student", "Welch"]:
        s = (
            pooled * mp.sqrt(N / (n * m))
            if k == "Student"
            else mp.sqrt(var(a) / n + var(b) / m)
        )
        yield (
            k,
            [
                mean(a),
                mean(b),
                sd(a),
                sd(b),
                mean(a) - mean(b),
                s,
                (mean(a) - mean(b)) / pooled,
                r2(k),
                n - 1,
                m - 1,
            ],
        )
    yield "MannWhitney", [2 * ref("MannWhitney", "U") / (n * m) - 1, tied(x)]
    diffs = diff(*sample("WordMemory"))
    nz = [abs(t) for t in diffs if t]
    yield (
        "Wilcoxon",
        [
            4 * ref("Wilcoxon", "V") / (len(nz) * (len(nz) + 1)) - 1,
            diffs.count(0),
            tied(nz),
        ],
    )
    yield "Kruskal", [2, *map(mean, split(ranks(x), g))]
    yield "Friedman", [3, *map(mean, zip(*map(ranks, zip(*growth))))]
    yield "Lilliefors", [mean(act), sd(act), len(act)]
    for k, col in [("Pearson", verbal), ("PearsonLarge", ed)]:
        yield k, [len(col) - 2, ref(k, "r") ** 2]
    yield "Partial", [len(act) - 4]
    yield (
        "CompareR",
        flat(
            [mp.atanh(cor(i, j)), len(i)]
            for i, j in zip(split(verbal, gender), split(math, gender))
        ),
    )
    opts = []
    for cut in sorted(set(x)):
        tp1 = sum(t >= cut for t in a)
        fp1 = sum(t >= cut for t in b)
        sens, spec = mp.mpf(tp1) / n, 1 - mp.mpf(fp1) / m
        opts.append(
            [cut, sens, spec, sens + spec - 1, tp1, fp1, m - fp1, n - tp1, n, m]
        )
    yield "ROC", max(opts, key=lambda v: v[3])
    for key, name in [("Items", "bfi"), ("Reverse", "small.msq")]:
        cols = sample(name)
        lo, span = (1, 5) if key == "Items" else (0, 3)
        if not lo:
            cols[3:] = [[3 - t for t in y] for y in cols[3:]]
        scores = total(cols)
        size = round(len(scores) * 0.27)

        def share(x, sgn):
            above = sum(sgn * (y - x) > 0 for y in scores)
            return max(0, min(1, mp.mpf(size - above) / scores.count(x)))

        weights = {z: share(z, 1) - share(z, -1) for z in set(scores)}
        out = []
        for j, col in enumerate(cols):
            disc = mp.fdot(col, [weights[z] for z in scores]) / (size * span)
            out.extend(
                [
                    mean(col),
                    sd(col),
                    (mean(col) - lo) / span,
                    disc if lo else alpha(cols[:j] + cols[j + 1 :]),
                ]
            )
        yield key, out + [mean(scores) / len(cols), size, len(scores)]
    for key, name in [("Kappa", "schizophrenia2"), ("Weighted", "SexualFun")]:
        x1, x2, *w = sample(name)
        counts = w[0] if w else [mp.one] * len(x1)
        levels = sorted(set(x1 + x2))
        n = sum(counts)
        mat = matrix(
            len(levels),
            lambda i, j: (
                sum(
                    v
                    for a, b, v in zip(x1, x2, counts)
                    if a == levels[i] and b == levels[j]
                )
                / n
            ),
        )
        indep = mat * mp.ones(len(levels)) * mat
        out = []
        for power in [1, 2] if w else [0]:
            wt = matrix(
                len(levels),
                lambda i, j: (
                    1 - (mp.mpf(abs(i - j)) / (len(levels) - 1)) ** power
                    if power
                    else int(i == j)
                ),
            )
            out.extend([mp.fdot(wt, mat), mp.fdot(wt, indep)])
        yield key, out + [n]
    for key, name in [("ICC", "VocabGrowth"), ("Scoring", "sleep_disorder_df")]:
        cols = sample(name)
        n, k = len(cols[0]), len(cols)
        df = n - 1
        b = k * var(list(map(mean, zip(*cols))))
        j = n * var(list(map(mean, cols)))
        e = (sum(map(ss, cols)) / df - b) / (k - 1)
        w = (j + df * e) / n
        tests = []
        singles = []
        averages = []
        for i, (r, d) in enumerate(
            [(w, n * (k - 1)), (e, df * (k - 1)), (e, df * (k - 1))]
        ):
            if i < 2:
                tests.extend([b / r, df, d, fp(b / r, df, d)])
            q = ref(key, "ICC2")
            a = k * q * j
            c = (n * (1 + (k - 1) * q) - k * q) * e
            f = d * (a + c) ** 2 / (df * a * a + c * c) if i == 1 else d

            def critical(x, y):
                # Quantile by monotone inversion of the regularized beta tail.
                return mp.findroot(
                    lambda t: fp(t, x, y) - mp.mpf(".025"),
                    (1, 10),
                    solver="anderson",
                    maxsteps=200,
                )

            delta = (j - r) / n if i == 1 else 0
            for B in [b / critical(df, f), b * critical(f, df)]:
                singles.append((B - r) / (B + (k - 1) * r + k * delta))
                averages.append((B - r) / (B + delta))
        yield key, singles + averages + tests


def verify(fn):
    schema = json.loads((folder / "extra.json").read_text())

    def run(precision):
        mp.dps = precision
        results.clear()
        out = {}
        for k, values in fn():
            assert len(schema[k]) == len(values) and k not in out, (
                k,
                len(values),
                len(schema[k]),
            )
            out[k] = dict(zip(schema[k], map(mp.mpf, values)))
        return out

    first = run(100)
    second = run(150)
    assert first.keys() == second.keys()
    saved = {}
    for k, row in first.items():
        saved[k] = {}
        for field, v in row.items():
            w = second[k][field]
            assert mp.isfinite(v) and abs(v - w) <= abs(v) * mp.mpf("1e-30"), (
                k,
                field,
                v,
                w,
            )
            saved[k][field] = mp.nstr(v, 100)
    print(fn.__name__, sum(map(len, first.values())), flush=True)
    return saved


def factorial(a, b, y):
    # For two visits use orthogonal means and differences.
    mixed = b is None
    if mixed:
        rows = [list(r) for r in zip(*(groups(t, a) for t in y))]
        col = contrasts(a)
        u, v = [total(y), diff(*y)]
        df = len(a) - 3
        B, V, _, r = fit(v, *col)
        e = fit(u, *col)[3]
        main = [
            ((ss(u) - e) / 2, 2, e / 2),
            (B[0] ** 2 / (2 * V[0, 0]), 1, r / 2),
            ((ss(v) - r) / 2, 2, r / 2),
        ]
    else:
        rows = [
            [
                [t for i, j, t in zip(a, b, y) if i == u and j == v]
                for v in dict.fromkeys(b)
            ]
            for u in dict.fromkeys(a)
        ]
        u, v = contrasts(a), contrasts(b)
        blocks = [u, v, [[x * t for x, t in zip(i, j)] for i in u for j in v]]
        df = len(a) - 6
        e = fit(y, *flat(blocks))[3]
        main = [
            (fit(y, *flat(blocks[:i] + blocks[i + 1 :]))[3] - e, len(part), e)
            for i, part in enumerate(blocks)
        ]
    out = flat([s, d, df, r / df, s / (s + r)] for s, d, r in main)
    out += flat([len(z), mean(z), sd(z)] for z in flat(rows))
    for i, cells in enumerate(rows + list(zip(*rows))):
        d = len(cells) - 1
        ns = list(map(len, cells))
        means = list(map(mean, cells))
        avg = mean(flat(cells))
        s = sum(n * (t - avg) ** 2 for n, t in zip(ns, means))
        f2 = df
        if mixed and i < 3:
            r = ss(diff(*cells)) / 2
            f2 = ns[0] - 1
        else:
            r = sum(map(ss, cells)) if mixed else e
        mse = r / f2
        f = s / (mse * d)
        out.extend([s, d, f2, mse, f, fp(f, d, f2), s / (s + r)])
        for j, k in combinations(range(d + 1), 2):
            delta = means[j] - means[k]
            err = mp.sqrt(mse * (mp.one / ns[j] + mp.one / ns[k]))
            out.extend([delta, err, f2, delta / err, tp(delta / err, f2)])
    return out


def covariance(a, x, y):
    z = center(x)
    # Group-specific intercepts at the mean covariate, common vs separate slopes.
    levels = list(dict.fromkeys(a))
    indicators = [[int(t == l) for t in a] for l in levels]

    def model(cols):
        X = mp.matrix(list(zip(*cols)))
        V = (X.T * X) ** -1
        b = V * X.T * mp.matrix(y)
        return b, V, mp.norm(X * b - mp.matrix(y)) ** 2, len(y) - len(cols)

    b, V, e, d = model(indicators + [z])
    c, W, r, f = model(indicators + [[i * j for i, j in zip(v, z)] for v in indicators])
    gain = fit(y, x)[3] - e
    F = (e - r) * f / (2 * r)
    out = [gain / (gain + e), 2, f, F, fp(F, 2, f), 1 - r / e]

    def pairs(m, S, df):
        t = tcrit(df)
        for i, j in combinations(range(3), 2):
            delta = m[i] - m[j]
            w = mp.sqrt(S[i, i] + S[j, j] - 2 * S[i, j])
            out.extend([delta, w, delta - t * w, delta + t * w, tp(delta / w, df)])

    for i, col in enumerate(groups(y, a)):
        w = mp.sqrt(e * V[i, i] / d)
        out.extend(
            [len(col), mean(col), b[i], w, b[i] - w * tcrit(d), b[i] + w * tcrit(d)]
        )
    pairs(b, V * (e / d), d)
    lo = max(map(min, groups(x, a)))
    hi = min(map(max, groups(x, a)))
    points = [lo, (lo + hi) / 2, hi]
    out += points
    for point in points:
        A = mp.matrix(
            [
                [int(j == i) + (point - mean(x)) * int(j == i + 3) for j in range(6)]
                for i in range(3)
            ]
        )
        pairs(A * c, A * W * A.T * (r / f), f)
    return out


def multivariate(g, cols):
    p = len(cols)
    q = len(set(g)) - 1
    d = len(g) - q - 1
    s = min(p, q)
    r = max(p, q)
    from common import cross

    E = cross([fit(x, *contrasts(g))[2] for x in cols])
    T = cross(list(map(center, cols)))
    C = mp.cholesky(E) ** -1
    roots = mp.eigsy(C * (T - E) * C.T, eigvals_only=True)
    wilks = mp.det(E) / mp.det(T)
    power = mp.sqrt(mp.mpf((p * q) ** 2 - 4) / (p * p + q * q - 5))
    wd = (d - mp.mpf(p - q + 1) / 2) * power - mp.mpf(p * q - 2) / 2
    td = s * (d - p - 1) + 2
    roy = roots[p - 1]
    out = []
    for value, F, a, b in [
        (wilks, (wilks ** (-1 / power) - 1) * wd / (p * q), p * q, wd),
        (sum(roots), td * sum(roots) / (s * p * q), p * q, td),
        (roy, roy * (d - r + q) / r, r, d - r + q),
    ]:
        out.extend([value, F, a, b, fp(F, a, b)])
    for i in range(p):
        F = (T[i, i] / E[i, i] - 1) * d / q
        out.extend([q, d, F, fp(F, q, d), 1 - E[i, i] / T[i, i]])
    return out


def repeated():
    cols = sample("VocabGrowth")
    n = len(cols[0])
    d = len(cols) - 1
    means = list(map(mean, cols))
    subjects = list(map(mean, zip(*cols)))
    a, b, t = n * ss(means), (d + 1) * ss(subjects), ss(flat(cols))
    e = t - a - b
    out = flat([s, s / f, f] for s, f in [(a, d), (b, n - 1), (e, d * (n - 1))])
    # Eigenvalues of the covariance on the centered time-contrast subspace.
    from common import cross

    Z = cross([center(diff(col, subjects)) for col in cols])
    values = list(mp.eigsy(Z, eigvals_only=True))[1:]
    W = mp.fprod(values) / mean(values) ** d
    gg = sum(values) ** 2 / (d * mp.fdot(values, values))
    hf = min(1, (n * d * gg - 2) / (d * (n - 1 - d * gg)))
    rho = 1 - mp.mpf(2 * d * d + d + 2) / (6 * d * (n - 1))
    weight = (
        (d + 2)
        * (d - 1)
        * (d - 2)
        * (2 * d**3 + 6 * d**2 + 3 * (d + 1) + 2)
        / (288 * ((n - 1) * d * rho) ** 2)
    )
    z = -(n - 1) * rho * mp.log(W)
    out.extend([W, chi(z, 5) + weight * (chi(z, 9) - chi(z, 5))])
    for eps in (gg, hf):
        out.extend(
            [
                eps,
                d * eps,
                d * (n - 1) * eps,
                fp(a * (n - 1) / e, d * eps, d * (n - 1) * eps),
            ]
        )
    out += means
    for u, v in combinations(cols, 2):
        delta = diff(u, v)
        h = mean(delta)
        w = sd(delta) / mp.sqrt(n)
        out.extend(
            [h, var(delta), w, h / w, tp(h / w, n - 1), h * mp.sqrt(d * (n - 1) / e)]
        )
    return out + [a / t, a / (a + e), mp.sqrt(a / e)]


def anovas():
    g, h, x, m, y, *_ = sample("NeuroCog")
    cols = split(x, g)
    out = []
    for c in cols:
        dev = list(map(abs, center(c)))
        out.extend([len(c), mean(c), quantile(c, ".5"), mean(dev), quantile(dev, ".5")])
    yield "Levene", out + [len(x) - 1]
    e = sum(map(ss, cols))
    a = ss(x) - e
    d = len(x) - 3
    out = [
        a,
        e,
        a + e,
        a / 2,
        e / d,
        (a + e) / (d + 2),
        a / (a + e),
        mp.sqrt(a / e),
        d + 2,
    ]
    out += flat([mean(c), len(c), sum(c)] for c in cols)
    out += flat(
        [v, v * mp.sqrt(d / e)]
        for i, j in combinations(cols, 2)
        for v in [mean(i) - mean(j)]
    )
    yield "ANOVA", out
    yield "WelchANOVA", flat([mean(c), sd(c), len(c), var(c) / len(c)] for c in cols)
    group, score = sample("Friendly")
    cells = split(score, group)
    mse = sum(map(ss, cells)) / (len(score) - 3)
    yield (
        "Tukey",
        [
            abs(mean(i) - mean(j)) * mp.sqrt(len(i) / mse)
            for i, j in combinations(cells, 2)
        ],
    )
    yield "Repeated", repeated()
    yield "TwoWay", factorial(g, h, x)
    yield "Jury", factorial(*sample("MockJury"))
    arm, pre, post = sample("anorexia")
    yield "MixedANOVA", factorial(arm, None, [pre, post])
    yield "ANCOVA", covariance(arm, pre, post)
    yield "MANOVA", multivariate(g, [x, m, y])
    grade, *outcomes = sample("AddHealth")
    yield "Grades", multivariate(grade, outcomes)


def linear():
    def model(y, cols):
        b, V, _, e = fit(y, *cols)
        n = len(y)
        k = len(cols)
        df = n - k - 1
        s = ss(y)
        V *= e / df
        F = (s - e) * df / (e * k)
        t = [v / w for v, w in zip(b, se(V))]
        rows = [[v, w, u, tp(u, df)] for v, w, u in zip(b, se(V), t)]
        return rows, [1 - e / s, 1 - e * (n - 1) / (s * df), F, fp(F, k, df)], V, e

    y, a, b, c, _ = sample("sat.act")
    ed, v = sample("Vocab")
    for name, t, cols in [
        ("SimpleOLS", v, [ed]),
        ("OLS", y, [a, b, c]),
        ("Stepwise", y, [b, a, c]),
    ]:
        rows, stats, V, e = model(t, cols)
        k = len(cols)
        n = len(t)
        vals = (
            flat(r[2:] for r in rows)
            + stats[2:]
            + [k, n - k - 1, ss(t) - e, e, ss(t), n - 1]
        )
        if name == "OLS":
            vals += [
                ss(col) / fit(col, *[x for x in cols if x is not col])[3]
                for col in cols
            ]
            vals += [V[i, j] for i in range(1, k + 1) for j in range(i, k + 1)]
        yield name, vals
    vals = []
    for cols in [[c], [c, a, b]]:
        rows, stats, _, _ = model(y, cols)
        vals += flat(rows) + stats + [len(cols), len(y) - len(cols) - 1]
    yield "Blocks", vals
    x, m, y, w = sample("NeuroCog")[2:6]
    n = len(y)
    u, v = center(x), center(w)
    r, S, _, e = model(y, [u, v])
    t, T, V, h = model(y, [u, v, [a * b for a, b in zip(u, v)]])
    q = tcrit(n - 4)
    slope = t[1][0]
    interaction = t[3][0]
    out = []
    for z in [-sd(w), 0, sd(w)]:
        estimate = slope + interaction * z
        err = mp.sqrt(V[1, 1] + 2 * z * V[1, 3] + z * z * V[3, 3])
        out += [
            estimate / err,
            tp(estimate / err, n - 4),
            estimate - q * err,
            estimate + q * err,
            z + mean(w),
        ]
    F = (e - h) * (n - 4) / h
    poly = [
        interaction**2 - q * q * V[3, 3],
        2 * (slope * interaction - q * q * V[1, 3]),
        slope**2 - q * q * V[1, 1],
    ]
    yield (
        "Moderation",
        out
        + flat(r)
        + S
        + flat(t)
        + T
        + [T[0] - S[0], F, fp(F, 1, n - 4)]
        + [mean(w) + z for z in sorted(mp.polyroots(poly))],
    )
    # Recursive saturated path model. Joint likelihood including the exogenous distribution.
    A, U, _, s = fit(m, x)
    B, W, _, r = fit(y, x, m)
    a, d, b = A[1], B[1], B[2]
    va = U[1, 1] * s / n
    vb = W[2, 2] * r / n
    vd = W[1, 1] * r / n
    vi = b * b * va + a * a * vb
    out = []
    for i, (est, variance, scale) in enumerate(
        [
            (a, va, sd(x) / sd(m)),
            (d, vd, sd(x) / sd(y)),
            (b, vb, sd(m) / sd(y)),
            (a * b, vi, sd(x) / sd(y)),
            (d + a * b, vi + vd + 2 * a * W[1, 2] * r / n, sd(x) / sd(y)),
        ]
    ):
        se0 = mp.sqrt(variance)
        z = est / se0
        out.extend(
            [z, normalp(z), est * scale, est - zcrit() * se0, est + zcrit() * se0]
        )
        if i >= 3:
            out.append(se0)
    loss = n * (3 * (1 + mp.log(2 * mp.pi)) + mp.log(ss(x) * s * r / n**3))
    yield "SEM", out + [1 - s / ss(m), 1 - r / ss(y), loss + 18, loss + 9 * mp.log(n)]


def resampling():
    for name in ["NeuroCog", "Garcia"]:
        parallel = name == "NeuroCog"
        x, m, y, w = sample(name)[2:6] if parallel else sample(name)
        if not parallel:
            x, m, w = center(x), m, center(w)
            # The second regression uses the same full-sample centering on every draw.
            mc = center(m)
        n = len(x)

        def estimates(idx):
            u, t, z, v = [[col[i] for i in idx] for col in [x, m, y, w]]
            if parallel:
                a, b = fit(t, u)[0][1], fit(v, u)[0][1]
                _, d, c, h = fit(z, u, t, v)[0]
                return [a, b, d, c, h, a * c, b * h, d + a * c + b * h]
            a = fit(t, u, v, [i * j for i, j in zip(u, v)])[0]
            b = fit(z, u, [mc[i] for i in idx])[0]
            return [b[1]] + flat(
                [l, l * b[2]] for p in [-sd(w), 0, sd(w)] for l in [a[1] + p * a[3]]
            )

        raw = estimates(range(n))
        draws = [
            estimates(list(map(int, line.split())))
            for line in (folder / (name + ".draws")).read_text().splitlines()
        ]
        assert len(draws) == 100
        out = []
        for i, (value, values) in enumerate(zip(raw, zip(*draws))):
            if not parallel and i % 2:
                out.append(mean(sample(name)[3]) + ((i - 3) // 2) * sd(w))
            out += [
                value,
                sd(values),
                quantile(values, ".025"),
                quantile(values, ".975"),
            ]
            if parallel:
                scale = [
                    sd(x) / sd(m),
                    sd(x) / sd(w),
                    sd(x) / sd(y),
                    sd(m) / sd(y),
                    sd(w) / sd(y),
                ] + [sd(x) / sd(y)] * 3
                out.append(value * scale[i])
        if parallel:
            yield "Parallel", out + [(raw[5] + raw[6]) * sd(x) / sd(y)]
        else:
            for y0, cols in [(m, [x, w, [a * b for a, b in zip(x, w)]]), (y, [x, mc])]:
                b, V, _, e = fit(y0, *cols)
                df = n - len(b)
                out += flat(
                    [a, s, a / s, tp(a / s, df)] for a, s in zip(b, se(V * (e / df)))
                ) + [1 - e / ss(y0), df]
            yield "Conditional", out


def mixed_models():
    mixed_tests()
    for key, name, predictor in [
        ("LMM", "sleepstudy", "days"),
        ("HLM", "MathAchieve", "SES"),
    ]:
        g, x, y = sample(name)
        n = len(g)
        slope = key == "LMM"
        df = n - len(set(g)) - 1
        b = ref(key, "intercept")
        a = ref(key, predictor)
        out = []
        for v, s in [
            (b, ref(key, "interceptSE")),
            (a, ref(key, predictor + "SE" if slope else "SESse")),
        ]:
            t = v / s
            half = tcrit(df) * s
            out.extend([df, t, tp(t, df), v - half, v + half])
        k = 6 if slope else 4
        ll = ref(key, "logLik")
        out.extend([2 * k - 2 * ll, k * mp.log(n - 2) - 2 * ll])
        sig = ref(key, "residualVar")
        G = mp.matrix([[ref(key, "interceptVar")]])
        if slope:
            G = mp.matrix(
                [
                    [G[0, 0], ref(key, "covariance")],
                    [ref(key, "covariance"), ref(key, "slopeVar")],
                ]
            )
            out.append(G[1, 0] / mp.sqrt(G[0, 0] * G[1, 1]))
        out.extend([n, len(set(g)), 1, df, t * t, tp(t, df)])
        residual = []
        for u, v in zip(split(x, g), split(y, g)):
            Z = mp.matrix([[1] * len(u)] + ([u] if slope else [])).T
            d = mp.matrix([j - b - a * i for i, j in zip(u, v)])
            blup = mp.lu_solve(Z.T * Z + sig * G**-1, Z.T * d)
            residual.extend(abs(t) / mp.sqrt(sig) for t in d - Z * blup)
        yield key, out + [sum(v > 3 for v in residual), max(residual)]


def categorical():
    g, _, x, _, _, _, age = sample("NeuroCog")
    for name, (z, V, ll) in logits().items():
        binary = name == "Logistic"
        ordinal = name == "Ordinal"
        y = sample("bfi")[4] if ordinal else ([int(t == 1) for t in g] if binary else g)
        n = len(y)
        null = sum(c * mp.log(mp.mpf(c) / n) for c in Counter(y).values())
        out = []
        for i, (b, s) in enumerate(zip(z, se(V))):
            if not binary:
                out.append(s)
            out.extend([b / s, normalp(b / s)])
            if i < 2 if ordinal else i % 3:
                out.append(mp.exp(b))
        k = len(z) - len(set(y)) + 1
        lr = 2 * (ll - null)
        if not binary:
            out.append(lr)
        out.extend([k, chi(lr, k)])
        if binary:
            freq = Counter(
                (j, int(z[0] + a * z[1] + b * z[2] >= 0)) for j, a, b in zip(y, x, age)
            )
            out.extend(freq[j, i] for j in [0, 1] for i in [0, 1])
            c = mp.matrix([1, mean(x), mean(age)])
            u = mp.fdot(c, z)
            h = zcrit() * mp.sqrt((c.T * V * c)[0])
            out.extend(map(mp.sigmoid, [u, u - h, u + h]))
        yield name, out


def mixture():
    z, rows = profiles()
    cols = sample("NeuroCog")[2:6]
    n = len(rows)
    mu = [z[1:5], z[5:9]]
    v = list(map(mp.exp, z[9:]))
    out = [mean(col) + sd(col) * a for group in mu for a, col in zip(group, cols)]
    out.extend(mp.sqrt(t * var(c)) for t, c in zip(v, cols))
    sets = [[], []]
    for row in rows:
        a, b = [sum((x - u) ** 2 / s for x, u, s in zip(row, group, v)) for group in mu]
        p = mp.sigmoid(z[0] + (b - a) / 2)
        sets[int(p < 0.5)].append(max(p, 1 - p))
    out += list(map(len, sets)) + list(map(mean, sets))
    ll = -2 * n * (1 + mp.log(2 * mp.pi * (n - 1) / n))
    penalty = mp.log(mp.mpf(n + 2) / 24)
    bic = 8 * mp.log(n) - 2 * ll
    yield (
        "LPA",
        out
        + [
            13 * penalty - 2 * ref("LPA", "logLik"),
            ll,
            16 - 2 * ll,
            bic,
            8 * penalty - 2 * ll,
            8,
            13,
            1 if bic < ref("LPA", "BIC") else 2,
        ],
    )


def efa():
    factors()
    cols = sample("bfi")
    n = len(cols[0])
    R = matrix(5, lambda i, j: cor(cols[i], cols[j]))
    inv = R**-1
    out = [10, chi(ref("EFA", "chiSquare"), 10)]
    l = mp.matrix([ref("EFA", "loading" + str(i + 1)) for i in range(5)])
    for i in range(5):
        a = sum(R[i, j] ** 2 for j in range(5) if j != i)
        b = sum(inv[i, j] ** 2 / (inv[i, i] * inv[j, j]) for j in range(5) if j != i)
        out.extend([a / (a + b), l[i] ** 2, 1 - l[i] ** 2])
    S = l * l.T + mp.diag([1 - v**2 for v in l])
    null = -mp.log(mp.det(R))
    objective = mp.log(mp.det(S)) + null + mp.fdot(S**-1, R) - 5
    weight = n - mp.mpf("3.5") - mp.mpf(2) / 3
    stat = objective * weight
    out.extend(
        [
            stat,
            5,
            chi(stat, 5),
            mp.sqrt(stat / (5 * n) - mp.one / (n - 1)),
            1 - (stat - 5) / (ref("EFA", "chiSquare") - 10),
            (null / 10 - objective / 5) / (null / 10 - 1 / weight),
            mp.norm(S - R) / mp.sqrt(40),
        ]
    )
    out += observed_roots(R)[1]
    yield "EFA", out + [mp.fdot(l, l), mp.fdot(l, l) / 5]


def rmsea_limits(stat, df, n):
    # Invert the noncentral chi-square mixture. Precompute gamma terms at fixed x.
    gamma = []
    a = df / 2
    x = stat / 2
    term = mp.gammainc(a, 0, x, regularized=True)
    mass = mp.exp(-x) * x**a / mp.gamma(a + 1)
    while term > mp.mpf("1e-75"):
        gamma.append(term)
        term -= mass
        a += 1
        mass *= x / a

    def cdf(rate):
        prob = mp.exp(-rate)
        result = mp.zero
        for i, t in enumerate(gamma):
            result += prob * t
            prob *= rate / (i + 1)
        return result

    for p in [mp.mpf(".95"), mp.mpf(".05")]:
        if gamma[0] <= p:
            yield 0
        else:
            low, high = mp.zero, stat + 100
            for _ in range(200):
                mid = (low + high) / 2
                if cdf(mid) > p:
                    low = mid
                else:
                    high = mid
            assert abs(cdf(mid) - p) < mp.mpf("1e-50")
            yield mp.sqrt(2 * mid / (df * n))


def confirmatory():
    _, missing_chi, missing_df = incomplete()
    ordinal_tests()
    P, raw, trace = complete()
    # lavaan uses the unscaled statistic with tr(U Gamma) for MLR intervals.
    intervals = {
        "CFA": (raw, trace, 301),
        "CFAml": (raw, ref("CFAml", "df"), 301),
        "FIML": (missing_chi, missing_df, 2800),
        "WLSMV": (ref("WLSMV", "chiSquare"), ref("WLSMV", "df"), 2694 - 1),
    }
    cols = sample("HS1939")
    for name, arguments in intervals.items():
        multi = name.startswith("CFA")
        labels = (
            ["x" + str(i + 1) for i in range(9)]
            if multi
            else ["N" + str(i + 1) for i in range(5)]
        )
        groups0 = (
            [list(range(i, i + 3)) for i in range(0, 9, 3)]
            if multi
            else [list(range(5))]
        )
        out = []
        for block in groups0:
            for i in block[1:]:
                v = ref(name, labels[i]) / ref(name, labels[i] + "SE")
                out.extend([v, normalp(v)])
        out += list(rmsea_limits(*arguments))
        if multi:
            out.extend(
                P[i, j] / mp.sqrt(P[i, i] * P[j, j])
                for i, j in combinations(range(3), 2)
            )
        for block in groups0:
            L = [ref(name, "std." + labels[i]) for i in block]
            v = mp.fdot(L, L)
            out.extend([sum(L) ** 2 / (sum(L) ** 2 + len(L) - v), v / len(L)])

        def avg(pairs):
            return mean([abs(cor(cols[i], cols[j])) for i, j in pairs])

        for u, v in combinations(groups0, 2):
            out.append(
                avg([(i, j) for i in u for j in v])
                / mp.sqrt(avg(combinations(u, 2)) * avg(combinations(v, 2)))
            )
        yield name, out


# Fields returned by the fitted R objects or directly by standard summaries.
# Other fields are reconstructed in expanded.R from the data or fitted parameters.
outputs = {
    "Frequency": r"expected\d+|residual\d+",
    "Independence": r"expected\d+",
    "OneSample": r"mean|sem",
    "Student": r"mean[AB]|sem",
    "Welch": r"mean[AB]|sem",
    "Paired": r"meanDiff|sem",
    "ANOVA": r"(MS|SS)[bw]",
    "Repeated": r"(MS|SS|df)(b|subj|error|Subj|Error)|sphericity\..+|pair\d+\.(se|t|p)",
    "ANCOVA": r"slope\.(df1|df2|f|p)",
    "MANOVA": r"mult.+|uni\d+\.(df1|df2|f|p)",
    "SimpleOLS": r"term.+|F|df[RE]|SSe|cov\d+",
    "Blocks": r"step\d+\.(term.+|r2|r2adj|F|df[RE])",
    "Moderation": r"step\d+\.(term.+|r2|r2adj|F)|delta[Fp]",
    "Conditional": r"model.+|direct.estimate",
    "Parallel": r"path\d+\.estimate",
    "HLM": r"fixed\d+\.(df|t|p)|aic|bic|block\..+",
    "CFA": r"loading\d+\.z|correlation\d+|low|high",
    "SEM": r"path\d+\.(z|se|low|high|standardized)|r2_\d+|aic|bic",
}
for alias, original in {
    "Grades": "MANOVA",
    "Stepwise": "SimpleOLS",
    "OLS": "SimpleOLS",
    "LMM": "HLM",
    "CFAml": "CFA",
    "FIML": "CFA",
    "WLSMV": "CFA",
}.items():
    outputs[alias] = outputs[original]


def write(references):
    schema = json.loads((folder / "extra.json").read_text())
    assert references.keys() == schema.keys()
    rows = {}
    for key, *values in csv.reader((folder / "extras.csv").read_text().splitlines()):
        fields = schema[key.split(".")[0]]
        assert key not in rows and len(fields) == len(values), key
        assert all(mp.isfinite(mp.mpf(v)) for v in values)
        rows[key] = dict(zip(fields, values))
    entries = []
    for key, values in schema.items():
        base = rows.pop(key)
        tuned = rows.pop(key + ".adjusted", {})
        assert values.keys() == references[key].keys()
        for field, x in values.items():
            ref = references[key][field]
            gap = mp.nstr(abs(mp.mpf(ref) - x), 18)
            origin = (
                "output" if re.fullmatch(outputs.get(key, ""), field) else "formula"
            )
            adjusted = tuned.get(field, "")
            if key == "EFA" and not re.fullmatch(
                r"item\d+\.[hu]|fit\.(?!df).+|variance|proportion", field
            ):
                adjusted = ""
            entries.append(
                [key, field, repr(x), base[field], origin, adjusted, ref, gap]
            )
    assert not rows and len(entries) == 1309
    with (folder / "expanded.csv").open("w") as out:
        writer = csv.writer(out, lineterminator="\n")
        writer.writerow(
            [
                "method",
                "field",
                "psychpen",
                "R",
                "rSource",
                "adjustedR",
                "reference",
                "absError",
            ]
        )
        writer.writerows(entries)


if __name__ == "__main__":
    references = {}
    for fn in [
        basic,
        anovas,
        linear,
        resampling,
        mixed_models,
        categorical,
        mixture,
        efa,
        confirmatory,
    ]:
        batch = verify(fn)
        assert not references.keys() & batch.keys()
        references.update(batch)
    write(references)
