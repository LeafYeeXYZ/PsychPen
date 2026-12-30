"""Solve stationarity equations for categorical regression, factor analysis and mixture models.

求解分类回归、因素分析和混合分布模型的驻点方程。
"""

from collections import Counter

from common import cor, matrix, mean, newton, record, sample, se, var
from mpmath import mp


def logits():
    fits = {}
    group, _, x, _, _, _, age = sample("NeuroCog")
    items = sample("bfi")
    for method in ["Logistic", "Ordinal", "Multinomial"]:
        ordinal = method == "Ordinal"
        binary = method == "Logistic"
        k = 7 if ordinal else 3 if binary else 6
        observations = (
            Counter(zip(items[0], items[1], items[4])) if ordinal else Counter(zip(x, age, group))
        )
        n = sum(observations.values())

        def score(*z, lik=False):
            g = [mp.zero] * k
            ll = mp.zero
            for (u, v, label), count in observations.items():
                i = int(label)
                if ordinal:
                    eta = u * z[0] + v * z[1]
                    lo = mp.sigmoid(z[i] - eta) if i > 1 else mp.zero
                    hi = mp.sigmoid(z[i + 1] - eta) if i < 6 else mp.one
                    p = hi - lo
                    g[0] += count * u * (lo + hi - 1)
                    g[1] += count * v * (lo + hi - 1)
                    if i > 1:
                        g[i] -= count * lo * (1 - lo) / p
                    if i < 6:
                        g[i + 1] += count * hi * (1 - hi) / p
                else:
                    i = int(i == 1) if binary else i - 1
                    t = [mp.one] + [
                        mp.exp(z[j] + u * z[j + 1] + v * z[j + 2]) for j in range(0, k, 3)
                    ]
                    p = t[i] / sum(t)
                    for j in range(1, len(t)):
                        e = count * (int(i == j) - t[j] / sum(t))
                        for l, w in enumerate([1, u, v]):
                            g[3 * (j - 1) + l] += e * w
                if lik:
                    ll += count * mp.log(p)
            return ll if lik else g

        start = [0, 0, -2, -1, 0, 1, 2] if ordinal else [0] * k
        z = newton(score, start)
        info = -mp.jacobian(score, z)
        mp.cholesky(info)
        ll = score(*z, lik=True)
        fits[method] = z, info**-1, ll
        values = list(z)
        if binary:
            prop = mp.mpf(group.count(1)) / n
            null = n * (prop * mp.log(prop) + (1 - prop) * mp.log1p(-prop))
            values.extend([*se(info**-1), 2 * (ll - null)])
        record(method, values + [2 * k - 2 * ll, mp.log(n) * k - 2 * ll], "all")
    return fits


def factors():
    cols = sample("bfi")
    p = len(cols)
    I = range(p)
    r = matrix(p, lambda i, j: cor(cols[i], cols[j]))
    inv = r**-1
    s = sum(r[i, j] ** 2 for i in I for j in range(i))
    t = sum(inv[i, j] ** 2 / (inv[i, i] * inv[j, j]) for i in I for j in range(i))

    def score(*z):
        l = mp.matrix(z[:p])
        K = (l * l.T + mp.diag(z[p:])) ** -1
        A = K - K * r * K
        return [*(2 * A * l), *[A[i, i] for i in I]]

    z = newton(score, [mp.mpf(".7")] * p + [mp.mpf(".5")] * p)
    assert all(0 < u < 1 for u in z[p:])
    mp.cholesky(mp.jacobian(score, z))
    record(
        "EFA",
        {"KMO": s / (s + t), "chiSquare": -mp.log(mp.det(r)) * (len(cols[0]) - mp.mpf("3.5"))},
    )
    ev = mp.eigsy(r, eigvals_only=True)
    out = {"loading" + str(i + 1): z[i] for i in I}
    out.update({"eigenvalue" + str(i + 1): ev[p - 1 - i] for i in I})
    record("EFA", out, "all")

    def minres(*l):
        return [sum((l[i] * l[j] - r[i, j]) * l[j] for j in I if j != i) for i in I]

    l = newton(minres, [mp.mpf(".6")] * p)
    mp.cholesky(mp.jacobian(minres, l))
    assert all(0 < x < 1 for x in l)
    record("Omega", [1 - (p - mp.fdot(l, l)) / sum(r)], "all")


def profiles():
    cols = sample("NeuroCog")[2:6]
    p = len(cols)
    n = len(cols[0])
    rows = list(
        zip(
            *[
                [(v - m) / s for v in col]
                for col in cols
                for m, s in [(mean(col), mp.sqrt(var(col)))]
            ]
        )
    )

    def score(*params, output=False):
        mix = mp.sigmoid(params[0])
        a = params[1 : p + 1]
        b = params[p + 1 : 2 * p + 1]
        inv = [mp.exp(-v) for v in params[-p:]]
        g = [mp.zero] * len(params)
        ll = entropy = 0
        for row in rows:
            u = [x - y for x, y in zip(row, a)]
            v = [x - y for x, y in zip(row, b)]
            left = mix * mp.exp(-mp.fdot(inv, [x * x for x in u]) / 2)
            right = (1 - mix) * mp.exp(-mp.fdot(inv, [x * x for x in v]) / 2)
            q = left / (left + right)
            if output:
                ll += mp.log(left + right)
                entropy += q * mp.log(q) + (1 - q) * mp.log1p(-q)
                continue
            g[0] += q - mix
            for j in range(p):
                g[1 + j] += q * u[j] * inv[j]
                g[1 + p + j] += (1 - q) * v[j] * inv[j]
                g[1 + 2 * p + j] += ((q * u[j] ** 2 + (1 - q) * v[j] ** 2) * inv[j] - 1) / 2
        if output:
            ll -= n * (p * mp.log(2 * mp.pi) + sum(params[-p:])) / 2
            return [
                ll,
                2 * len(g) - 2 * ll,
                mp.log(n) * len(g) - 2 * ll,
                1 + entropy / (n * mp.log(2)),
            ]
        return g

    z = newton(score, [0] + [-0.75] * p + [0.75] * p + [-0.5] * p)
    mp.cholesky(-mp.jacobian(score, z))
    record("LPA", score(*z, output=True), "all")
    return z, rows


def parallel():
    # Fixed draws. For each bound-active item the reduced diagonal is capped at .995.
    import struct

    from common import folder, quantile

    p = 5

    def roots(cols, start):
        r = matrix(p, lambda i, j: cor(cols[i], cols[j]))
        cap = mp.mpf(".995")
        active = [v * v >= cap for v in start]

        def score(*l):
            return [
                sum((l[i] * l[j] - r[i, j]) * l[j] for j in range(p) if j != i)
                + (l[i] * (l[i] ** 2 - cap) if active[i] else 0)
                for i in range(p)
            ]

        l = newton(score, start)
        mp.cholesky(mp.jacobian(score, l))
        assert active == [v * v >= cap for v in l]
        for i in range(p):
            r[i, i] = l[i] ** 2
        return list(mp.eigsy(r, eigvals_only=True))[::-1]

    cols = sample("bfi")
    n = len(cols[0])
    observed = roots(cols, [0.6] * p)
    sims = []
    for i in range(1, 11):
        b = (folder / ("parallel%d.bin" % i)).read_bytes()
        values = list(map(mp.mpf, struct.unpack("<%dd" % ((n + 1) * p), b)))
        sims.append(roots([values[j * n : (j + 1) * n] for j in range(p)], values[n * p :]))
    count = 0
    for value, sim in zip(observed, zip(*sims)):
        if value <= quantile(sim, ".95"):
            break
        count += 1
    record("EFA", {"suggested": count}, "all")
