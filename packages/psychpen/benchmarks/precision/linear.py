"""Check regression estimates, linear contrasts and fixed bootstrap samples.

核对回归估计、线性对比和固定抽样索引下的 Bootstrap 结果。
"""

from common import fit, folder, fp, mean, quantile, record, sample, se, ss, var
from mpmath import mp


def linear(y, *x):
    b, inv, _, rss = fit(y, *x)
    df = len(y) - len(b)
    return [*b, *se(inv * (rss / df)), 1 - rss / ss(y), 1 - rss / ss(y) * (len(y) - 1) / df]


def regression():
    ed, v = sample("Vocab")
    record("SimpleOLS", linear(v, ed))
    y, a, b, c, d = sample("sat.act")
    full = linear(y, a, b, c)
    record("OLS", full)
    stress, z = sample("StressAnxiety")
    record("Quadratic", list(fit(z, stress, [i * i for i in stress])[0]))
    selected = []
    cols = [a, b, c, d]
    rss = ss(y)
    while len(selected) < len(cols):
        value, i = min(
            (fit(y, *[cols[k] for k in selected], x)[3], j)
            for j, x in enumerate(cols)
            if j not in selected
        )
        df = len(y) - len(selected) - 2
        if fp((rss / value - 1) * df, 1, df) >= mp.mpf(".05"):
            break
        selected.append(i)
        rss = value
    record("Stepwise", [*[k + 1 for k in selected], *linear(y, *[cols[k] for k in selected])])
    delta = full[-2] - linear(y, c)[-2]
    F = delta / (1 - full[-2]) * (len(y) - 4) / 2
    record("Blocks", [delta, F, fp(F, 2, len(y) - 4)], ["p"])
    _, _, x, m, y, w, _ = sample("NeuroCog")
    a, A, _, u = fit(m, x)
    b, B, _, v = fit(y, x, m)
    indirect = a[1] * b[2]
    record("Mediation", [a[1], b[2], b[1], indirect, fit(y, x)[0][1]])
    record(
        "SEM",
        [
            a[1],
            b[1],
            b[2],
            se(A * (u / len(x)))[1],
            *se(B * (v / len(x)))[1:],
            indirect,
            b[1] + indirect,
        ],
    )
    b, B, _, v = fit(y, x, w, [i * j for i, j in zip(x, w)])
    values = []
    for sign in [-1, 0, 1]:
        c = mp.matrix([0, 1, 0, mean(w) + sign * mp.sqrt(var(w))])
        values.extend([mp.fdot(c, b), mp.sqrt((c.T * B * c)[0] * v / (len(y) - 4))])
    record("Moderation", values)


def bootstrap():
    for key, name in [("Parallel", "NeuroCog"), ("Conditional", "Garcia")]:
        x, m, y, w = sample(name)[2:6] if key == "Parallel" else sample(name)
        mu = mean(w)

        def effect(idx):
            a, b, c, d = [[col[i] for i in idx] for col in [x, m, y, w]]
            if key == "Parallel":
                beta = fit(c, a, b, d)[0]
                return fit(b, a)[0][1] * beta[2] + fit(d, a)[0][1] * beta[3]
            centered = [v - mu for v in d]
            interaction = [i * j for i, j in zip(a, centered)]
            return fit(b, a, centered, interaction)[0][3] * fit(c, a, b)[0][2]

        draws = [
            effect(list(map(int, s.split())))
            for s in (folder / (name + ".draws")).read_text().splitlines()
        ]
        assert len(draws) == 100
        record(
            key,
            [
                effect(range(len(x))),
                mp.sqrt(var(draws)),
                quantile(draws, ".025"),
                quantile(draws, ".975"),
            ],
            "all",
        )
