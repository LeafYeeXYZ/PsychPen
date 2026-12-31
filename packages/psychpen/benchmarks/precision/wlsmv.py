"""Verify two-factor WLSMV fits using standardized factor correlations.
用标准化因子相关复核两因子 WLSMV 模型。
"""

import csv
import json
from collections import Counter
from itertools import combinations
from pathlib import Path

from mpmath import mp

from common import mean, newton
from latent import indices
from ordinal import pair, thresholds


def standardize(column):
    center = mean(column)
    sd = mp.sqrt(mean([(x - center) ** 2 for x in column]))
    return [(x - center) / sd for x in column], sd


def polyserial(categories, cuts, z):
    # Differentiate the conditional likelihood with respect to the fitted margins.
    freq = Counter(zip(categories, z))
    n = len(z)

    def scores(r, mu=0, sd=1, bounds=cuts):
        root = mp.sqrt(1 - r * r)
        cache = {}

        def boundary(i, x):
            if i < 0:
                return 0, 0
            if i == len(bounds):
                return 1, 0
            if (i, x) not in cache:
                t = bounds[i]
                q = (t - r * x) / root
                cache[i, x] = mp.ncdf(q), mp.npdf(q) * (r * t - x) / root**3
            return cache[i, x]

        for i, value in freq:
            x = (value - mu) / sd
            lo, dl = boundary(i - 1, x)
            hi, dh = boundary(i, x)
            yield (dh - dl) / (hi - lo)

    def score(*args):
        return mp.fdot(freq.values(), scores(*args)) / n

    r = mp.findroot(score, (0, mp.mpf(".05")), tol=mp.mpf("1e-70"))
    info = -mp.diff(score, r)
    assert info > 0 and abs(r) < 1 and abs(score(r)) < mp.mpf("1e-60")
    location = mp.diff(lambda mu: score(r, mu), 0)
    scale = mp.diff(lambda sd: score(r, 0, sd), 1)
    effects = []
    for i, t in enumerate(cuts):

        def vary(v):
            return score(r, 0, 1, cuts[:i] + [v] + cuts[i + 1 :])

        effects.append(mp.diff(vary, t) / mp.npdf(t))
    shift = [
        mp.fsum(w * (int(k <= i) - mp.ncdf(cuts[i])) for i, w in enumerate(effects))
        for k in range(len(cuts) + 1)
    ]
    influence = {}
    for (k, x), s in zip(freq, scores(r)):
        ds = (x * x - 1) / 2
        influence[k, x] = (s + shift[k] + location * x + scale * ds) / info + r * ds
    return r, [influence[key] for key in zip(categories, z)]


def interval(stat, df, n):
    # Invert the Poisson mixture, summing central chi-square CDFs backwards.
    x = stat / 2
    top = int(stat * 3)
    shape = mp.mpf(df) / 2 + top
    cdf = mp.gammainc(shape, 0, x, regularized=True)
    step = x ** (shape - 1) * mp.exp(-x) / mp.gamma(shape)
    terms = []
    for j in range(top, 0, -1):
        cdf += step
        terms.append(cdf)
        step *= (mp.mpf(df) / 2 + j - 1) / x

    def probability(lam):
        rate = lam / 2
        mass = mp.exp(-rate)
        result = mass * terms[-1]
        for j in range(1, top):
            mass *= rate / j
            result += mass * terms[-j - 1]
        assert mass < mp.mpf("1e-90")
        return result

    ends = []
    for sign in [-1, 1]:
        target = mp.mpf(".95") if sign == -1 else mp.mpf(".05")
        start = stat - df + sign * mp.mpf("3.3") * mp.sqrt(stat)
        root = mp.findroot(lambda v: probability(v) - target, start, tol=mp.mpf("1e-75"))
        assert root > 0 and abs(probability(root) - target) < mp.mpf("1e-60")
        ends.append(mp.sqrt(root / ((n - 1) * df)))
    return ends


def moments():
    names = ["N1", "N2", "N3", "N4", "E1", "E2", "E3", "E4", "education", "age", "gender"]
    with (Path(__file__).resolve().parents[1] / "datasets/bfi.csv").open() as file:
        rows = [
            [int(row[name]) for name in names]
            for row in csv.DictReader(file)
            if all(row[name] for name in names)
        ]
    n = len(rows)
    assert n == 2447
    cols = list(zip(*rows))
    x = [[v - 1 for v in col] for col in cols[:8]]
    cuts = list(map(thresholds, x))
    nodes, weights = mp.gauss_quadrature(64 if mp.dps == 100 else 96, "legendre")
    rule = [((t + 1) / 2, w / 2) for t, w in zip(nodes, weights)]
    stats = [
        pair(x[i], x[j], cuts[i], cuts[j], rule, start=0) for i, j in combinations(range(8), 2)
    ]
    (y, sy), (age, sz) = map(standardize, cols[8:10])
    stats.extend(polyserial(c, t, z) for z in [y, age] for c, t in zip(x, cuts))
    cov = mp.fdot(y, age) / n
    stats.extend([(cov, [a * b - cov for a, b in zip(y, age)]), (mp.one, [a * a - 1 for a in age])])
    # Thresholds, means and the outcome variance are unconstrained and project out.
    values, influence = zip(*stats)
    gamma = mp.zeros(len(stats))
    for i, col in enumerate(influence):
        for j in range(i + 1):
            gamma[i, j] = gamma[j, i] = mp.fdot(col, influence[j]) / n
    return n, mp.matrix(values), gamma, sy, sz


def fit(n, values, gamma, sy, sz, mixed):
    # A and B have unit variance. Age Z predicts A, A predicts B, and B and Z
    # predict education Y. The SD of Z remains a free nuisance parameter.
    def moments(*par):
        load = par[:8]
        b = par[8]
        out = [
            load[i] * load[j] * (1 if i // 4 == j // 4 else b) for i, j in combinations(range(8), 2)
        ]
        if mixed:
            a, c, d, s = par[9:]
            out.extend(l * (c * b + d * a if i < 4 else c + d * a * b) for i, l in enumerate(load))
            out.extend(l * a * s * (1 if i < 4 else b) for i, l in enumerate(load))
            out.extend([s * (c * a * b + d), s * s])
        return mp.matrix(out)

    start = [0.8, 0.8, 0.7, 0.6, 0.6, 0.7, -0.5, -0.6, 0.3]
    if mixed:
        start.extend([-0.1, 0, 0.25, 1])
    count = len(moments(*start))
    values, gamma = values[:count, :], gamma[:count, :count]
    mp.cholesky(gamma)
    weights = mp.diag([1 / gamma[i, i] for i in range(count)])

    def jacobian(par):
        # Every moment is at most quadratic in each coordinate separately.
        matrix = mp.zeros(count, len(par))
        for j in range(len(par)):
            delta = mp.eye(len(par))[:, j]
            matrix[:, j] = (
                moments(*(mp.matrix(par) + delta)) - moments(*(mp.matrix(par) - delta))
            ) / 2
        return matrix

    def score(*par):
        residual = moments(*par) - values
        return jacobian(par).T * (weights * residual)

    params = newton(score, start)
    hessian = mp.jacobian(score, params)
    mp.cholesky(hessian)
    assert all(abs(v) < 1 for v in params[:9]) and params[0] > 0 and params[4] > 0
    if mixed:
        a, c, d, s = params[9:]
        assert abs(a) < 1 and s > 0 and c * c + d * d + 2 * c * d * a * params[8] < 1
    jac = jacobian(params)
    residual = values - moments(*params)
    raw = (n - 1) * mp.fdot(residual, weights * residual)
    df = count - len(params)
    wj = weights * jac
    u = weights - wj * (jac.T * wj) ** -1 * wj.T
    product = u * gamma
    tr = sum(product[i, i] for i in range(count))
    scale = mp.sqrt(mp.fdot(product, product.T) / df)
    stat = df + (raw - tr) / scale

    pairs = count - int(mixed)
    wg = (weights * gamma)[:pairs, :pairs]
    base = (n - 1) * mp.fdot(values[:pairs, :], (weights * values)[:pairs, :])
    baseline = pairs + (base - pairs) * mp.sqrt(pairs / mp.fdot(wg, wg.T))
    p = 10 if mixed else 8
    diff = residual[:pairs, :]
    fit = indices(stat, df, baseline, pairs, n - 1)
    fit.extend(interval(stat, df, n))
    fit.append(mp.sqrt(2 * mp.fdot(diff, diff) / (p * (p + 1))))

    # Return unstandardized paths on the original scales with marker loadings fixed to one.
    def targets(*par):
        if not mixed:
            return mp.matrix([par[1] / par[0]])
        b, a, c, d, s = par[8:]
        first = a * par[0] / (s * sz)
        indirect = sy * a * b * c / (s * sz)
        return mp.matrix([first, indirect, indirect + sy * d / (s * sz)])

    sensitivity = mp.jacobian(targets, params) * hessian**-1 * wj.T * n / (n - 1)
    vcov = sensitivity * gamma * sensitivity.T / (n - 1)
    mp.cholesky(vcov)
    out = {"fit": list(fit)}
    if mixed:
        # N4 and age follow the 28 item pairs and eight education covariances.
        j = 28 + 8 + 3
        out["n4Age"] = [values[j] * sz, gamma[j, j] * sz**2]
    for j, key in enumerate(["path", "indirect", "total"] if mixed else ["loading"]):
        estimate = targets(*params)[j]
        se = mp.sqrt(vcov[j, j])
        out[key] = [estimate, se, estimate / se]
    if not mixed:
        load = list(params[:4])
        num = mp.fsum(load) ** 2
        square = mp.fdot(load, load)
        out["quality"] = [num / (num + 4 - square), square / 4]
    return out


def reference(precision):
    mp.dps = precision
    data = moments()
    return {key: fit(*data, key == "sem") for key in ("cfa", "sem")}


def check():
    saved = json.loads(Path(__file__).with_suffix(".json").read_text())
    first, second = reference(100), reference(150)
    assert first.keys() == second.keys() == saved.keys()
    for model, fields in first.items():
        assert fields.keys() == second[model].keys() == saved[model].keys()
        for name, values in fields.items():
            other = second[model][name]
            assert len(values) == len(other)
            for x, y in zip(values, other):
                assert abs(x - y) <= abs(x) * mp.mpf("1e-30"), (model, name, x, y)
            assert list(map(float, values)) == saved[model][name], (model, name, values)
    print("WLSMV: bfi CFA and mixed SEM verified at 100 and 150 digits", flush=True)
