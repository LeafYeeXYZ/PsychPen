"""Fit BIG5 reference models directly from the pinned data archive.

直接用指定版本的 BIG5 数据拟合参考模型。
"""

import csv
import hashlib
import io
import json
import os
import sys
import zipfile
from itertools import combinations
from pathlib import Path

import gmpy2 as g
import numpy as np
from gmpy2 import mpfr as F
from mpmath import mp

n = 19718
pairs = list(combinations(range(30), 2))
names = [f"{dim}{i}" for dim in "ENACO" for i in range(1, 11)]


def data():
    datasets = Path(__file__).resolve().parents[3] / "public" / "datasets"
    raw = (Path(os.environ.get("PSYCHPEN_DATA", datasets)) / "BIG5.zip").read_bytes()
    assert (
        hashlib.sha256(raw).hexdigest()
        == "67953298d75d3279d0486e7f4ec0195efc26a9e790b15e511cbcf4551751ba53"
    )
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        rows = csv.DictReader(io.StringIO(archive.read("BIG5/data.csv").decode()), delimiter="\t")
        matrix = np.array([[int(row[name]) for name in names] for row in rows])
    complete = matrix[((1 <= matrix) & (matrix <= 5)).all(axis=1)]
    assert complete.shape == (n, 50)
    return complete.T.copy()


def path(name):
    return folder / f"{name}-{digits}.json"


def rectangles(a):
    return [
        a[i + 1][j + 1] - a[i][j + 1] - a[i + 1][j] + a[i][j] for i in range(5) for j in range(5)
    ]


def pair(count, a, b, rule):
    # Plackett's identity. Integrate from independence to rho, using an
    # analytic second derivative of each rectangle probability for Newton.
    pi = g.const_pi()
    x, y = a[0], b[0]
    ax, by = a[1], b[1]
    terms = [(u * v, (u * u + v * v) / 2) for u in x for v in y]
    r = F(0)
    for _ in range(24):
        p, d, h = [[[F(0)] * 6 for _ in range(6)] for _ in range(3)]
        for i in range(5):
            p[i + 1][5], p[5][i + 1] = ax[i], by[i]
        s = 1 - r * r
        factors = []
        if r:
            for t, w in rule:
                z = r * t
                den = 1 - z * z
                factors.append((z / den, 1 / den, r * w / (2 * pi * g.sqrt(den))))
        for k, (uv, q) in enumerate(terms):
            i, j = divmod(k, 4)
            p[i + 1][j + 1] = ax[i] * by[j] + sum(w * g.exp(u * uv - v * q) for u, v, w in factors)
            f = g.exp((r * uv - q) / s) / (2 * pi * g.sqrt(s))
            d[i + 1][j + 1] = f
            h[i + 1][j + 1] = f * (r / s + ((1 + r * r) * uv - 2 * r * q) / (s * s))
        P, D, H = map(rectangles, (p, d, h))
        assert min(P) > 0
        T = [v / u for u, v in zip(P, D)]
        score = sum(c * t for c, t in zip(count, T))
        fisher = sum(c * t * t for c, t in zip(count, T))
        curvature = fisher - sum(c * h0 / p0 for c, h0, p0 in zip(count, H, P))
        if abs(score) < F("1e-65"):
            break
        r += min(F(".25"), max(F("-.25"), score / curvature))
    assert abs(score) < F("1e-65") and curvature > 0 and abs(r) < 1

    def effects(left, right, cdf, transpose):
        weights = []
        for i, u in enumerate(left):
            conditional = [0] + [g.erfc((r * u - v) / g.sqrt(2 * s)) / 2 for v in right] + [1]
            total = F(0)
            for j in range(5):
                for row, sign in [(i, 1), (i + 1, -1)]:
                    k = 5 * j + row if transpose else 5 * row + j
                    total += sign * (conditional[j + 1] - conditional[j]) * count[k] * T[k] / P[k]
            weights.append(total)
        return [sum(w * (int(j <= i) - cdf[i]) for i, w in enumerate(weights)) for j in range(5)]

    left = effects(x, y, ax, False)
    right = effects(y, x, by, True)
    influence = [(n * t - left[k // 5] - right[k % 5]) / fisher for k, t in enumerate(T)]
    assert abs(sum(c * v for c, v in zip(count, influence))) < F("1e-60")
    return [str(r), *map(str, influence)]


def moments():
    codes = data()[:30] - 1
    cuts = []
    for col in codes:
        probabilities = [F(int(v)) / n for v in np.bincount(col).cumsum()]
        quantiles = [
            F(str(mp.sqrt(2) * mp.erfinv(2 * mp.mpf(str(v)) - 1))) for v in probabilities[:-1]
        ]
        cuts.append((quantiles, probabilities))
    nodes, weights = mp.gauss_quadrature(64 if digits == 100 else 96, "legendre")
    rule = [(F(str((t + 1) / 2)), F(str(w / 2))) for t, w in zip(nodes, weights)]
    rows = []
    for k, (i, j) in enumerate(pairs):
        counts = np.bincount(5 * codes[i] + codes[j], minlength=25).tolist()
        rows.append(pair(counts, cuts[i], cuts[j], rule))
        if k % 50 == 0:
            print("pairs", k + 1)
    path("pairs").write_text(json.dumps(rows))


def gamma():
    # Count joint responses to each pair of item pairs. Dot the two score
    # tables with these integer counts using fixed-point integer arithmetic.
    rows = json.loads(path("pairs").read_text())
    codes = data()[:30] - 1
    idx = np.array([5 * codes[i] + codes[j] for i, j in pairs], dtype=np.int32)
    scale = 1 << mp.prec
    tables = [[g.mpz(g.rint(F(x) * scale)) for x in row[1:]] for row in rows]
    result = []
    for i, a in enumerate(tables):
        block = []
        index = idx[i] * 25
        for j in range(i + 1):
            counts = np.bincount(index + idx[j], minlength=625).tolist()
            b = tables[j]
            v = sum(
                x * sum(c * y for c, y in zip(counts[k : k + 25], b) if c)
                for x, k in zip(a, range(0, 625, 25))
            )
            block.append(str(F(v) / (n * scale * scale)))
        result.append(block)
        if i % 100 == 0:
            print("gamma", i + 1)
    path("gamma").write_text(json.dumps(result))


def intervals(test, df):
    # Poisson mixture for noncentral chi-square. Evaluate its derivative in
    # the same pass. The mean is about 36,500 for this dataset.
    x = F(str(test)) / 2
    a = df // 2
    term = g.exp(-x)
    for i in range(1, a + 1):
        term *= x / i
    prob = F(1)
    series = []
    for i in range(int(x) + 6000):
        series.append((prob, term))
        prob -= term
        term *= x / (a + i + 1)
    assert abs(prob) < F("1e-90")
    for sign in (-1, 1):
        target = F(".95") if sign < 0 else F(".05")
        rate = x - a + sign * F("1.645") * g.sqrt(2 * x - a)
        for _ in range(10):
            weight = g.exp(-rate)
            cdf = slope = F(0)
            for k, (p, mass) in enumerate(series, 1):
                cdf += weight * p
                slope += weight * mass
                weight *= rate / k
            if abs(cdf - target) < F("1e-60"):
                break
            rate += (cdf - target) / slope
        assert abs(cdf - target) < F("1e-60")
        yield mp.sqrt(2 * mp.mpf(str(rate)) / (df * (n - 1)))


def dump(name, results):
    assert all(mp.isfinite(v) for v in results.values())
    path(name).write_text(
        json.dumps({key: mp.nstr(v, digits) for key, v in results.items()}, indent=2)
    )
    print(name, digits, "digits,", len(results), "reference values")


def cfa():
    # Free thresholds cancel. The remaining moment vector has 435 entries.
    rho = [mp.mpf(row[0]) for row in json.loads(path("pairs").read_text())]
    gamma = [list(map(mp.mpf, row)) for row in json.loads(path("gamma").read_text())]
    q = len(rho)
    w = [1 / gamma[i][i] for i in range(q)]
    correlations = list(combinations(range(3), 2))
    factors = [
        (i, j) if i // 10 == j // 10 else (i, j, 30 + correlations.index((i // 10, j // 10)))
        for i, j in pairs
    ]
    # Signs come from item wording. All marker loadings are positive.
    reversed_items = {2, 4, 6, 8, 10, 12, 14, 22, 24, 26, 28, 29, 30}
    z = mp.matrix(
        [mp.mpf("-.6" if i in reversed_items else ".6") for i in range(1, 31)] + [0, 0, 0]
    )
    for iteration in range(20):
        gradient = mp.zeros(33, 1)
        A, H = mp.zeros(33), mp.zeros(33)
        residual, jac = [], []
        for k, indices in enumerate(factors):
            e = mp.fprod(z[u] for u in indices) - rho[k]
            row = {u: mp.fprod(z[t] for t in indices if t != u) for u in indices}
            residual.append(e)
            jac.append(row)
            for i, di in row.items():
                gradient[i] += di * w[k] * e
                for j, dj in row.items():
                    A[i, j] += di * dj * w[k]
                    if i != j:
                        H[i, j] += e * w[k] * mp.fprod(z[t] for t in indices if t != i and t != j)
        H += A
        if mp.norm(gradient, mp.inf) < mp.mpf("1e-65"):
            break
        z -= mp.lu_solve(A if iteration < 6 else H, gradient)
    assert mp.norm(gradient, mp.inf) < mp.mpf("1e-65")
    assert all(abs(z[i]) < 1 for i in range(30)) and all(z[i] > 0 for i in (0, 10, 20))
    phi = mp.eye(3)
    for k, (i, j) in enumerate(correlations):
        phi[i, j] = phi[j, i] = z[30 + k]
    mp.cholesky(phi)
    mp.cholesky(H)
    # Evaluate traces using the rank-33 projection. C = J'W Gamma,
    # K = C W J. Keep the observed Hessian for the sandwich covariance.
    C = [[mp.zero] * q for _ in range(33)]
    norm = mp.zero
    for i, row in enumerate(gamma):
        for j, value in enumerate(row):
            norm += (1 if i == j else 2) * w[i] * w[j] * value**2
            for u, deriv in jac[i].items():
                C[u][j] += deriv * w[i] * value
            if i != j:
                for u, deriv in jac[j].items():
                    C[u][i] += deriv * w[j] * value
    K, B = mp.zeros(33), mp.zeros(33)
    for i, c in enumerate(C):
        cw = [v * t for v, t in zip(c, w)]
        for k, row in enumerate(jac):
            for j, deriv in row.items():
                K[i, j] += cw[k] * deriv
        for j in range(i + 1):
            B[i, j] = B[j, i] = mp.fdot(cw, C[j])
    inv = A**-1
    projection = inv * K
    trace = q - sum(projection[i, i] for i in range(33))
    square = norm - 2 * mp.fdot(inv, B) + mp.fdot(projection, projection.T)

    def raw(values):
        return (n - 1) * mp.fsum(v * v * t for v, t in zip(values, w))

    df = q - 33
    test = df + (raw(residual) - trace) * mp.sqrt(df / square)
    base = q + (raw(rho) - q) * mp.sqrt(q / norm)
    free = [i for i in range(30) if i % 10]
    D = mp.zeros(27, 33)
    for j, i in enumerate(free):
        m = i - i % 10
        D[j, i], D[j, m] = 1 / z[m], -z[i] / z[m] ** 2
    S = D * (H**-1) * n / (n - 1)
    cov = S * K * S.T / (n - 1)
    mp.cholesky(cov)
    result = {
        "chiSquare": test,
        "df": df,
        "p": mp.gammainc(df // 2, test / 2, mp.inf, regularized=True),
        "CFI": 1 - (test - df) / (base - q),
        "TLI": 1 - (test - df) * q / ((base - q) * df),
        "RMSEA": mp.sqrt((test - df) / (df * (n - 1))),
        "SRMR": mp.sqrt(mp.fdot(residual, residual) / 465),
    }
    for i in range(30):
        result["std." + names[i]] = z[i]
    for j, i in enumerate(free):
        result[names[i]] = z[i] / z[i - i % 10]
        result[names[i] + "SE"] = mp.sqrt(cov[j, j])
    for j, i in enumerate(free, 1):
        v = result[names[i]] / result[names[i] + "SE"]
        result[f"loading{j}.z"] = v
        result[f"loading{j}.p"] = mp.erfc(abs(v) / mp.sqrt(2))
    result["low"], result["high"] = intervals(test, df)
    for k in range(3):
        result[f"correlation{k + 1}"] = z[30 + k]
        L = list(z[10 * k : 10 * k + 10])
        v = mp.fdot(L, L)
        result[f"quality{k + 1}.cr"] = sum(L) ** 2 / (sum(L) ** 2 + 10 - v)
        result[f"quality{k + 1}.ave"] = v / 10

    def average(a, b):
        subset = [abs(r) for (i, j), r in zip(pairs, rho) if i // 10 == a and j // 10 == b]
        return mp.fsum(subset) / len(subset)

    for k, (i, j) in enumerate(correlations, 1):
        result[f"htmt{k}"] = average(i, j) / mp.sqrt(average(i, i) * average(j, j))
    dump("WLSMV", result)


def profiles():
    # Score in original units. The Jacobian of standardization only shifts ll.
    raw = data()
    reverse = [1, 3, 5, 7, 9, 11, 13, 20, 22, 24, 26, 31, 33, 35, 37, 41, 43, 45]
    raw[reverse] = 6 - raw[reverse]
    X = raw.reshape(5, 10, n).sum(axis=1).T.copy()
    p = X.shape[1]
    # Independent starting values from several EM fits. Newton below solves
    # the *observed* score and checks the full information at the optimum.
    best = -np.inf
    for direction in np.vstack([np.ones(p), np.eye(p)]):
        a = X.mean(axis=0) - X.std(axis=0) * direction / 2
        b = 2 * X.mean(axis=0) - a
        v = X.var(axis=0)
        alpha = 0
        for _ in range(300):
            odds = alpha + (X - (a + b) / 2) @ ((a - b) / v)
            probs = 1 / (1 + np.exp(-odds))
            total = probs.sum()
            alpha = np.log(total / (n - total))
            new = probs @ X / total
            b = (1 - probs) @ X / (n - total)
            v = X.var(axis=0) - total * (n - total) / n**2 * (new - b) ** 2
            delta = max(abs(a - new))
            a = new
            if delta < 1e-9:
                break
        ll = (
            (np.logaddexp(0, odds) - np.logaddexp(0, alpha)).sum()
            - n / 2 * np.log(v).sum()
            - (((X - b) ** 2) / v).sum() / 2
        )
        if ll > best:
            best = ll
            if a[0] > b[0]:
                a, b, alpha = b, a, -alpha
            z = mp.matrix([float(x) for x in [alpha, *a, *b, *np.log(v)]])
    rows = X.tolist()
    sx = list(map(int, X.sum(axis=0)))
    xx = list(map(int, (X * X).sum(axis=0)))
    sd = [mp.sqrt((q - mp.mpf(t) ** 2 / n) / (n - 1)) for q, t in zip(xx, sx)]
    for _ in range(12):
        mix = mp.sigmoid(z[0])
        mu = [list(z[1:6]), list(z[6:11])]
        var = list(map(mp.exp, z[11:]))
        a, b = mu
        coef = [(u - v) / s for u, v, s in zip(a, b, var)]
        const = z[0] - mp.fdot(coef, [(u + v) / 2 for u, v in zip(a, b)])
        c = F(str(const))
        beta = [F(str(t)) for t in coef]
        weighted = [F(0)] * (p + 1)
        second = [[F(0)] * (p + 1) for _ in range(p + 1)]
        post = []
        for row in rows:
            t = c + sum(v * x for v, x in zip(beta, row))
            prob = 1 / (1 + g.exp(-t))
            post.append((prob, t))
            h = prob * (1 - prob)
            u = [1, *row]
            for j, x in enumerate(u):
                weighted[j] += prob * x
                r = h * x
                for k in range(j + 1):
                    second[j][k] += r * u[k]
        S = mp.matrix(
            [[mp.mpf(str(second[max(i, j)][min(i, j)])) for j in range(6)] for i in range(6)]
        )
        count, *sum1 = (mp.mpf(str(x)) for x in weighted)
        # Louis identity. The missing information is D S D', where D
        # gives the coefficients of the difference in class scores.
        D = mp.zeros(16, 6)
        D[0, 0] = 1
        H = mp.zeros(16)
        H[0, 0] = n * mix * (1 - mix)
        gradient = mp.zeros(16, 1)
        gradient[0] = count - n * mix
        for j in range(p):
            ss = mp.mpf(xx[j])
            for group, (weight, total) in enumerate(
                [(count, sum1[j]), (n - count, sx[j] - sum1[j])]
            ):
                i = 1 + 5 * group + j
                u = mu[group][j]
                gradient[i] = (total - weight * u) / var[j]
                H[i, i] = weight / var[j]
                H[i, 11 + j] = H[11 + j, i] = gradient[i]
                ss += weight * u * u - 2 * u * total
                D[i, j + 1] = (1 - 2 * group) / var[j]
                D[i, 0] = -u * D[i, j + 1]
            gradient[11 + j] = (ss / var[j] - n) / 2
            H[11 + j, 11 + j] = ss / (2 * var[j])
            D[11 + j, j + 1] = -coef[j]
            D[11 + j, 0] = (a[j] + b[j]) * coef[j] / 2
        H -= D * S * D.T
        if mp.norm(gradient, mp.inf) < mp.mpf("1e-65"):
            break
        z += mp.lu_solve(H, gradient)
    assert mp.norm(gradient, mp.inf) < mp.mpf("1e-65") and a[0] < b[0] and 2 < count < n - 2
    mp.cholesky(H)
    base = n * mp.log(1 - mix) - n / 2 * sum(mp.log(2 * mp.pi * s / d**2) for s, d in zip(var, sd))
    base -= sum((q - 2 * u * t + n * u * u) / s for q, u, t, s in zip(xx, b, sx, var)) / 2
    logs = [g.log1p(g.exp(t)) for _, t in post]
    ll = base + mp.mpf(str(sum(logs)))
    entropy = 1 - mp.mpf(str(sum(v - q * t for v, (q, t) in zip(logs, post)))) / (n * mp.log(2))
    sets = [[max(q, 1 - q) for q, t in post if (t < 0) == k] for k in range(2)]
    penalty = mp.log(mp.mpf(n + 2) / 24)
    one = -mp.mpf(n * p) / 2 * (1 + mp.log(2 * mp.pi * (n - 1) / n))
    result = {"logLik": ll, "AIC": 32 - 2 * ll, "BIC": 16 * mp.log(n) - 2 * ll, "entropy": entropy}
    for i, v in enumerate(a + b, 1):
        result[f"mean{i}"] = v
    for i, v in enumerate(var, 1):
        result[f"sd{i}"] = mp.sqrt(v)
    for k, group in enumerate(sets, 1):
        result[f"count{k}"] = len(group)
        result[f"average{k}"] = mp.mpf(str(sum(group))) / len(group)
    result.update(
        {
            "sabic": 16 * penalty - 2 * ll,
            "one.ll": one,
            "one.aic": 20 - 2 * one,
            "one.bic": 10 * mp.log(n) - 2 * one,
            "one.sabic": 10 * penalty - 2 * one,
            "one.parameters": 10,
            "parameters": 16,
        }
    )
    result["bestK"] = 1 if result["one.bic"] < result["BIC"] else 2
    dump("LPA", result)


def verify():
    # Re-read serialized references and compare at the higher precision.
    mp.dps = 150
    browser = json.loads((folder / "big5-browser.json").read_text())
    with (folder / "big5-r.csv").open() as file:
        rows = list(csv.reader(file))
    r = {(m, k): float(v) for m, k, v in rows}
    assert len(r) == len(rows) == 380
    lines = []
    discrete = {"df", "count1", "count2", "one.parameters", "parameters", "bestK"}
    # Use the named outputs from the timing callbacks, regardless of CSV order.
    raw = {item for i, item in enumerate(names[:30]) if i % 10}
    primary = {
        "WLSMV": {"chiSquare", "df", "p", "CFI", "TLI", "RMSEA", "SRMR"}
        | {"std." + item for item in names[:30]}
        | raw
        | {item + "SE" for item in raw},
        "LPA": {"logLik", "AIC", "BIC", "entropy"},
    }
    for method, size in [("WLSMV", 159), ("LPA", 31)]:
        first, second = [
            json.loads((folder / f"{method}-{d}.json").read_text()) for d in (100, 150)
        ]
        cpu, gpu = browser[method]
        assert len(first) == size and first.keys() == second.keys() == cpu.keys() == gpu.keys()
        peak = [mp.zero] * 3
        assert primary[method] <= first.keys()
        for key, ref in first.items():
            x = mp.mpf(ref)
            y = mp.mpf(second[key])
            drift = abs(x - y) / abs(x) if x else abs(y)
            assert drift <= (mp.mpf("1e-30") if x else 0), (key, drift)
            peak[0] = max(peak[0], drift)
            values = [cpu[key], gpu[key], r[method, key], r[method + ".adjusted", key]]
            assert all(mp.isfinite(v) for v in values)
            errors = [abs(mp.mpf(v) - x) for v in values[:2]]
            scale = max(
                abs(x),
                n if key.split(".")[-1].lower() in {"loglik", "ll", "aic", "bic", "sabic"} else 1,
            )
            for j, e in enumerate(errors):
                peak[j + 1] = max(peak[j + 1], e / scale)
                assert e <= (0 if key in discrete else mp.mpf("1e-12") * scale), (method, key, j, e)
                if key == "p" or key.endswith(".p"):
                    assert x > 0
                    if x < mp.power(2, -1075):
                        assert values[j] == 0
                    else:
                        assert values[j] > 0 and abs(mp.log(values[j]) / mp.log(x) - 1) <= mp.mpf(
                            "1e-12"
                        )
            output = method == "WLSMV" and not (
                key.startswith(("quality", "htmt")) or key.endswith(".p")
            )
            direct = key == "df" or key.startswith("one.") or key == "parameters"
            lines.append(
                [
                    method + "Big5",
                    key,
                    "primary" if key in primary[method] else "expanded",
                    *values,
                    "output" if output else "formula",
                    "direct" if direct else "numeric",
                    ref,
                    mp.nstr(drift, 18),
                    *(mp.nstr(e, 18) for e in errors),
                ]
            )
        print(
            method, size, "max reference drift, CPU and GPU errors", *[mp.nstr(e, 8) for e in peak]
        )
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(
        [
            "method",
            "field",
            "section",
            "psychpen",
            "gpu",
            "R",
            "adjustedR",
            "rSource",
            "referenceType",
            "reference",
            "relativeDrift",
            "absError",
            "gpuAbsError",
        ]
    )
    writer.writerows(lines)
    (folder / "big5-precision.csv").write_text(out.getvalue())


if __name__ == "__main__":
    if len(sys.argv) != 2 or not __debug__:
        sys.exit("Run big5.py WORK_DIRECTORY with Python assertions enabled")
    folder = Path(sys.argv[1])
    for digits in (100, 150):
        mp.dps = digits
        g.get_context().precision = mp.prec
        moments()
        gamma()
        cfa()
        profiles()
    verify()
