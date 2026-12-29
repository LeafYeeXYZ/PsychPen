"""Derive SEM reference values from factor covariances and conditional regressions.

根据因子协方差和条件回归计算结构方程模型的参考值。
"""

from common import cross, fit, mean, newton, record, sample
from mpmath import mp


def centered(cols):
    return [[x - m for x in col] for col in cols for m in [mean(col)]]


def estimates(out, paths, effects, coefficients, covariance, variances, group=""):
    def transform(*b):
        return [*b, *[fn(*b) for fn in effects.values()]]

    values = transform(*coefficients)
    J = mp.jacobian(transform, coefficients)
    V = J * covariance * J.T
    for i, nodes in enumerate([*paths, *effects]):
        kind = "path" if i < len(paths) else "total" if len(nodes) == 2 else "indirect"
        name = ".".join(filter(None, [group, kind, *nodes]))
        se = mp.sqrt(V[i, i])
        out[name + ".estimate"] = values[i]
        out[name + ".se"] = se
        out[name + ".z"] = values[i] / se
        if variances:
            ratio = variances[nodes[0]] / variances[nodes[-1]]
            out[name + ".standardized"] = values[i] * mp.sqrt(ratio)


def latent(order, P, V, chi):
    # A complete recursive path model reparameterizes an unrestricted factor covariance.
    i, j, k = map("ABC".index, order)
    pairs = [(a, b) for a in range(3) for b in range(a + 1)]

    def regress(*params):
        S = mp.zeros(3)
        for (a, b), x in zip(pairs, params):
            S[a, b] = S[b, a] = x
        X = mp.matrix([[S[i, i], S[i, j]], [S[j, i], S[j, j]]])
        d, b = mp.lu_solve(X, mp.matrix([S[i, k], S[j, k]]))
        return [S[i, j] / S[i, i], b, d]

    z = [P[a, b] for a, b in pairs]
    J = mp.jacobian(regress, z)
    out = {"chiSquare": chi, "df": 24}
    direct = order[0] + order[2]
    effects = {order: lambda a, b, d: a * b, direct: lambda a, b, d: d + a * b}
    variances = {name: P[t, t] for t, name in enumerate("ABC")}
    estimates(out, [order[:2], order[1:], direct], effects, regress(*z), J * V * J.T, variances)
    return out


def serial(cols):
    x, y, z, w = cols
    n = len(x)
    S = cross(centered(cols)) / n
    (_, a), _, _, sy = fit(y, x)
    (_, b), _, _, sz = fit(z, y)
    (_, c, d), _, _, sw = fit(w, z, x)
    # Expected information uses the implied covariance of the last two predictors.
    cov = a * b * S[0, 0]
    X = mp.matrix([[S[2, 2], cov], [cov, S[0, 0]]])
    V = mp.zeros(4)
    V[0, 0] = sy / S[0, 0] / n**2
    V[1, 1] = sz / S[1, 1] / n**2
    V[2:, 2:] = X**-1 * sw / n**2
    variances = [S[t, t] for t in range(3)] + [sw / n + mp.fdot([c, d], X * mp.matrix([c, d]))]
    chi = n * mp.log(S[0, 0] * sy * sz * sw / n**3 / mp.det(S))
    out = {"chiSquare": chi, "df": 2}
    x, y, z, w = names = ["x0", "x1", "x2", "x3"]
    paths = [(x, y), (y, z), (z, w), (x, w)]
    effects = {
        (x, y, z): lambda a, b, c, d: a * b,
        (y, z, w): lambda a, b, c, d: b * c,
        tuple(names): lambda a, b, c, d: a * b * c,
        (x, w): lambda a, b, c, d: d + a * b * c,
    }
    estimates(out, paths, effects, [a, b, c, d], V, dict(zip(names, variances)))
    return out


def restricted(groups, p):
    # Profile out each group's intercept and residual variance under equal slopes.
    terms = []
    for cols in groups:
        C = cross(centered(cols[:p + 1]))
        terms.append((len(cols[0]), C[:p, :p], C[:p, p], C[p, p], fit(cols[p], *cols[:p])[3]))

    def score(*b):
        v = mp.matrix(b)
        return sum(n * (A * v - t) / (s + mp.fdot(v, A * v - 2 * t)) for n, A, t, s, _ in terms)

    start = mp.lu_solve(sum(t[1] for t in terms), sum(t[2] for t in terms))
    v = newton(score, list(start))
    mp.cholesky(mp.jacobian(score, v))
    return sum(n * mp.log((s + mp.fdot(v, A * v - 2 * t)) / rss) for n, A, t, s, rss in terms)


def grouped(neuro):
    groups = [[[x for x, g in zip(col, neuro[1]) if g == k] for col in neuro[2:5]] for k in (0, 1)]
    out = {"chiSquare": restricted(groups, 1) + restricted(groups, 2), "df": 3}
    paths = [("x0", "x1"), ("x0", "x2"), ("x1", "x2")]
    effects = {("x0", "x1", "x2"): lambda a, d, b: a * b, ("x0", "x2"): lambda a, d, b: d + a * b}
    coefficients, covariances = [], []
    for k, (x, y, z) in enumerate(groups):
        n = len(x)
        (_, a), A, _, sy = fit(y, x)
        (_, d, b), B, _, sz = fit(z, x, y)
        V = mp.zeros(3)
        V[0, 0] = A[1, 1] * sy / n
        V[1:, 1:] = B[1:, 1:] * sz / n
        variances = {"x" + str(j): mp.fdot(c, c) for j, c in enumerate(centered([x, y, z]))}
        estimates(out, paths, effects, [a, d, b], V, variances, str(k))
        coefficients.append(mp.matrix([a, d, b]))
        covariances.append(V)
    estimates(out, paths, {}, coefficients[1] - coefficients[0], sum(covariances), None, "difference")
    return out


def observed():
    neuro = sample("NeuroCog")
    record("SEMSerial", serial(neuro[2:6]))
    record("SEMGrowth", serial(sample("VocabGrowth")))
    record("SEMGroups", grouped(neuro), ["chiSquare"])
