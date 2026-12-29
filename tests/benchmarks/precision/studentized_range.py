"""Compute studentized range probabilities for tests/nativeStatistics.test.ts with mpmath.

用 mpmath 为 tests/nativeStatistics.test.ts 计算学生化极差分布的概率。
"""

from mpmath import mp


def ranges(k_values, n):
    # Joint density of the extreme order statistics in midpoint/range coordinates.
    # Integrate out the midpoint on the whole line, then average the chi-square
    # CDF over the resulting range density. For even k and even df the extension
    # across r=0 is smooth, as it is for odd k with odd df. Large k
    # also suppresses the endpoint to order k-2.
    h = mp.one / n
    phi = [mp.erf(i * h / mp.sqrt(2)) / 2 for i in range(24 * n + 1)]
    gaussian = [mp.exp(-((j * h) ** 2)) * (2 if j else 1) for j in range(11 * n)]
    tables = {k: [] for k in k_values}
    for i in range(1, 13 * n):
        half = i * h
        masses = [phi[i + j] + mp.sign(i - j) * phi[abs(i - j)] for j in range(len(gaussian))]
        weight = h**2 * mp.exp(-(half**2)) / mp.pi
        for k in k_values:
            prob = mp.fdot(gaussian, [v ** (k - 2) for v in masses])
            tables[k].append((2 * half, k * (k - 1) * weight * prob))
    return tables


def evaluate(dps, n):
    mp.dps = dps
    cases = [
        (2, 2, 6, 3),
        (3, 2.001, 8.3, 3),
        (3, 3.669724770642202, 5.25, 1.8973665961010275),
        (3, 6.248374512353707, 4.29, 7.479002866089018),
        (3, 3.195581488002672, 5.68, 0.8201498277207122),
        (3, 100, 3.36, 3),
        (3, 25000, 3.31, 3),
        (3, 25001, 3.31, 3),
        (3, 1e6, 3.31, 40),
        (4, 4, 5.76, 3),
        (4, 30, 3.84, 30),
        (5, 3, 7.5, 2),
        (7, 15, 4.75, 4),
        (6, 20, 4.45, 3),
        (10, 100, 4.58, 5),
        (20, 200, 5, 5),
        (100, 2, 22, 2),
        (100, 2, 22, 3),
        (100, 3.25, 14, 8),
        (141, 2.001, 23, 3),
        (141, 90, 6.56, 6),
    ]
    tables = ranges({k for k, *_ in cases if k > 3}, n)
    for k, df, start, q in cases:
        a = mp.mpf(df) / 2

        def tail(x):
            if k == 2:
                return mp.betainc(a, mp.mpf(".5"), 0, 4 * a / (4 * a + x**2), regularized=True)
            if k == 3:
                # Factor out the peak before integrating extremely small probabilities.
                b = x**2 / (4 * a)
                return (
                    (1 + b) ** (-a)
                    * 6
                    / mp.pi
                    * mp.quad(
                        lambda t: ((1 + b) / (1 + b / mp.cos(t) ** 2)) ** a,
                        [0, mp.pi / 6],
                    )
                )
            c = a / x**2
            return mp.fsum(w * mp.gammainc(a, 0, c * r**2, regularized=True) for r, w in tables[k])

        root = mp.findroot(
            lambda x: tail(x) - mp.mpf(".05"), (start, start * 1.01), tol=mp.mpf("1e-50")
        )
        assert root > 0 and abs(tail(root) - mp.mpf(".05")) < mp.mpf("1e-48")
        yield [k, df, q, root, tail(mp.mpf(q))]


def large_df(dps, n):
    # Resolve the narrow chi density around s=1 directly. Condition on the
    # maximum and integrate all the other observations over [x-qs, x].
    mp.dps = dps
    df, k, q = 25001, 141, mp.mpf("4.5")
    h = q / n
    stride = 4
    points = range(-n, 3 * n, stride)
    cdf = {i: mp.erfc(-i * h / mp.sqrt(2)) / 2 for i in range(-3 * n, 3 * n)}
    weights = [k * h * stride * mp.exp(-((i * h) ** 2) / 2) / mp.sqrt(2 * mp.pi) for i in points]
    total = prob = 0
    for j in range(-n // 12, n // 12):
        s = 1 + mp.mpf(j) / n
        w = s ** (df - 1) * mp.exp(df * (1 - s**2) / 2)
        prob += w * mp.fdot(weights, [(cdf[i] - cdf[i - n - j]) ** (k - 1) for i in points])
        total += w
    return 1 - prob / total


if __name__ == "__main__":
    p = large_df(100, 600)
    assert abs(p - large_df(150, 720)) < p * mp.mpf("1e-30")
    print("141 groups, df=25001, q=4.5", float(p), flush=True)
    first = list(evaluate(100, 40))
    for row, check in zip(first, evaluate(150, 48), strict=True):
        for x, y in zip(row, check):
            assert abs(x - y) <= abs(y) * mp.mpf("1e-30"), (row, x, y)
        print([float(x) for x in row], flush=True)
