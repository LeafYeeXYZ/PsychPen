"""Fit random slopes for balanced data and random intercepts for unequal group sizes by REML.

用限制性极大似然法拟合平衡数据的随机斜率模型和组大小不等的随机截距模型。
"""

from common import cov, cross, fit, mean, record, sample, se, split, var
from mpmath import mp


def random_intercept(group, y, *cols):
    # Profile out beta and residual variance using the block rank-one inverse.
    design = [[mp.one] * len(y), *cols, y]
    p = len(design) - 1
    df = len(y) - p
    full = cross(design)
    clusters = list(zip(*(split(col, group) for col in design)))
    sizes = [len(c[0]) for c in clusters]
    sums = [mp.matrix(list(map(sum, c))) for c in clusters]

    def evaluate(t, output=False):
        gram = full.copy()
        for s, n in zip(sums, sizes):
            gram -= s * s.T * (t / (1 + n * t))
        xx = gram[:p, :p]
        inv = xx**-1
        beta = inv * gram[:p, p]
        error = mp.matrix([*beta, -1])
        v = (error.T * gram * error)[0] / df
        if output:
            loss = (
                df * (1 + mp.log(2 * mp.pi * v))
                + mp.log(mp.det(xx))
                + sum(mp.log1p(n * t) for n in sizes)
            )
            return [t / (1 + t), *beta, *se(inv * v), -loss / 2, v, t * v]
        return sum(
            (
                n
                - (s[:p, :].T * inv * s[:p, :])[0] / (1 + n * t)
                - mp.fdot(s, error) ** 2 / (v * (1 + n * t))
            )
            / (1 + n * t)
            for n, s in zip(sizes, sums)
        )

    t = mp.findroot(
        lambda x: evaluate(x), (mp.mpf(".01"), mp.mpf("2")), solver="anderson", maxsteps=200
    )
    assert t > 0 and abs(evaluate(t)) < mp.mpf("1e-60") and mp.diff(evaluate, t) > 0
    return evaluate(t, True)


def tests():
    school, ses, z = sample("MathAchieve")
    null = random_intercept(school, z)[0]
    record("HLM", [null, *random_intercept(school, z, ses)[1:]], "all")
    group, days, y = sample("sleepstudy")
    subjects = split(y, group)
    n = len(subjects)
    x = split(days, group)[0]
    assert all(d == x for d in split(days, group))
    estimates = [fit(c, x) for c in subjects]
    a, b = zip(*(u[0] for u in estimates))
    S = mp.matrix([[var(a), cov(a, b)], [cov(a, b), var(b)]])
    v = sum(u[3] for u in estimates) / (n * (len(x) - 2))
    G = S - v * estimates[0][1]
    mp.cholesky(G)
    # Restricted likelihood from orthogonal within-subject residuals and subject slopes.
    df = n * len(x) - 2
    logdet = (
        (n - 1) * mp.log(mp.det(S))
        - n * mp.log(mp.det(estimates[0][1]))
        + 2 * mp.log(n)
        + n * (len(x) - 2) * mp.log(v)
    )
    ll = -(df * (1 + mp.log(2 * mp.pi)) + logdet) / 2
    record(
        "LMM",
        [
            random_intercept(group, y)[0],
            mean(a),
            mean(b),
            *se(S / n),
            ll,
            v,
            G[0, 0],
            G[1, 1],
            G[1, 0],
        ],
        ["nullICC"],
    )
