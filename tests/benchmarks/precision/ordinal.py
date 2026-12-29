"""Estimate polychoric correlations in two steps and fit a one-factor model by DWLS.

分两步估计多分相关系数，再用对角加权最小二乘法拟合单因子模型。
"""

from collections import Counter
from itertools import combinations

from common import cross, newton, record, sample
from latent import indices
from mpmath import mp


def thresholds(col):
    levels = sorted(set(col))[:-1]
    return [
        mp.sqrt(2) * mp.erfinv(2 * mp.mpf(sum(v <= j for v in col)) / len(col) - 1) for j in levels
    ]


def pair(x, y, a, b, rule, *, start=".55", influence=True):
    # Integrate the bivariate density in rho from independence to the trial value.
    count = Counter(zip(x, y))
    n = len(x)
    last = len(a)
    assert last == len(b)
    I = range(last + 1)

    def cells(r):
        def density(u, v, t):
            s = 1 - t * t
            return mp.exp((2 * u * v * t - u * u - v * v) / (2 * s)) / (2 * mp.pi * mp.sqrt(s))

        cdf = {}
        deriv = {}
        second = {}
        for i, u in enumerate(a):
            for j, v in enumerate(b):
                cdf[i, j] = mp.ncdf(u) * mp.ncdf(v) + r * sum(
                    w * density(u, v, r * t) for t, w in rule
                )
                deriv[i, j] = density(u, v, r)
                second[i, j] = mp.diff(lambda z: density(u, v, z), r)
        for i in I:
            cdf[i, last] = mp.ncdf(a[i]) if i < last else 1
            cdf[last, i] = mp.ncdf(b[i]) if i < last else 1

        def rectangles(values):
            return {
                (i, j): values.get((i, j), 0)
                - values.get((i - 1, j), 0)
                - values.get((i, j - 1), 0)
                + values.get((i - 1, j - 1), 0)
                for i in I
                for j in I
            }

        return rectangles(cdf), rectangles(deriv), rectangles(second)

    r = mp.mpf(start)
    for _ in range(20):
        P, D, H = cells(r)
        assert min(P.values()) > 0
        T = {k: D[k] / P[k] for k in count}
        score = sum(count[k] * T[k] for k in count)
        info = sum(count[k] * (T[k] ** 2 - H[k] / P[k]) for k in count)
        if abs(score) < mp.mpf("1e-60"):
            break
        r += max(-mp.mpf(".12"), min(mp.mpf(".12"), score / info))
    assert abs(score) < mp.mpf("1e-60") and info > 0 and abs(r) < 1

    if not influence:
        return r

    # Correct the empirical score for both sets of estimated marginal thresholds.
    def correction(left, right, reverse):
        s = mp.sqrt(1 - r * r)
        effects = []
        for i, u in enumerate(left):
            dist = [0] + [mp.ncdf((v - r * u) / s) for v in right] + [1]
            weight = 0
            for j in I:
                for h, sign in [(i, 1), (i + 1, -1)]:
                    k = (j, h) if reverse else (h, j)
                    if k in count:
                        weight += sign * (dist[j + 1] - dist[j]) * count[k] * T[k] / P[k]
            effects.append((weight, mp.ncdf(u)))
        return [sum(w * (int(j <= i) - p) for i, (w, p) in enumerate(effects)) for j in I]

    dx = correction(a, b, False)
    dy = correction(b, a, True)
    fisher = sum(count[k] * T[k] ** 2 for k in count)
    return r, [(n * T[i, j] - dx[i] - dy[j]) / fisher for i, j in zip(x, y)]


def tests():
    cols = sample("bfi")
    n = len(cols[0])
    p = len(cols)
    boundaries = list(map(thresholds, cols))
    X, W = mp.gauss_quadrature(64 if mp.dps == 100 else 96, "legendre")
    rule = [((x + 1) / 2, w / 2) for x, w in zip(X, W)]
    pairs = list(combinations(range(p), 2))
    codes = [[int(v) - 1 for v in c] for c in cols]
    rho, influence = zip(
        *(pair(codes[i], codes[j], boundaries[i], boundaries[j], rule) for i, j in pairs)
    )
    # Free marginal thresholds project out. Only the correlation block remains.
    gamma = cross(influence) / n
    weights = mp.diag([1 / gamma[i, i] for i in range(len(pairs))])

    def model(*z):
        return mp.matrix([z[i] * z[j] for i, j in pairs])

    def jacobian(z):
        J = mp.zeros(len(pairs), p)
        for k, (i, j) in enumerate(pairs):
            J[k, i], J[k, j] = z[j], z[i]
        return J

    def score(*z):
        return jacobian(z).T * weights * (model(*z) - mp.matrix(rho))

    l = newton(score, [0.8, 0.8, 0.7, 0.6, 0.55])
    assert all(0 < x < 1 for x in l)
    hessian = mp.jacobian(score, l)
    mp.cholesky(hessian)
    J = jacobian(l)
    U = weights - weights * J * (J.T * weights * J) ** -1 * J.T * weights

    # Delta fixes each response variance at one. Divide by the marker loading
    # and propagate uncertainty in both the marker and the other loadings.
    def marker_loadings(*z):
        return mp.matrix([v / z[0] for v in z[1:]])

    # The observed information uses (n - 1) / n times the DWLS objective.
    sensitivity = mp.jacobian(marker_loadings, l) * hessian**-1 * J.T * weights * n / (n - 1)
    vcov = sensitivity * gamma * sensitivity.T / (n - 1)
    mp.cholesky(vcov)
    se = [mp.sqrt(vcov[i, i]) for i in range(p - 1)]

    def adjusted(r, df, M):
        raw = (n - 1) * mp.fdot(r, weights * r)
        A = M * gamma
        trace = sum(A[i, i] for i in range(A.rows))
        return df + (raw - trace) * mp.sqrt(df / mp.fdot(A, A.T))

    residual = mp.matrix(rho) - model(*l)
    test = adjusted(residual, 5, U)
    base = adjusted(mp.matrix(rho), 10, weights)
    record(
        "WLSMV",
        [
            *indices(test, 5, base, 10, n - 1),
            mp.sqrt(mp.fdot(residual, residual) / 15),
            *l,
            *marker_loadings(*l),
            *se,
        ],
        "all",
    )
