from collections import Counter

from common import cor, diff, matrix, mean, record, sample, ss, total, var, zcrit
from mpmath import mp


def alpha(cols):
    p = len(cols)
    return mp.mpf(p) / (p - 1) * (1 - sum(map(var, cols)) / var(total(cols)))


def items():
    bfi = sample("bfi")
    record("Alpha", [alpha(bfi)])
    record("Dichotomous", [alpha(sample("ADHD_df"))])
    r = cor(total(bfi[:4:2]), total(bfi[1:4:2]))
    record("Split", [2 * r / (1 + r)])
    record("Retest", [cor(*sample("VocabGrowth")[:2])])
    mood = sample("small.msq")
    mood[3:] = [[3 - v for v in col] for col in mood[3:]]
    for key, cols in [("Items", bfi), ("Reverse", mood)]:
        t = total(cols)
        out = [alpha(cols), mean(t), mp.sqrt(var(t)), *[cor(c, diff(t, c)) for c in cols]]
        if key == "Items":
            out.extend(alpha(cols[:j] + cols[j + 1 :]) for j in range(len(cols)))
        else:
            m = round(len(t) * 0.27)
            # Ties crossing either cutoff share the remaining slots.
            count = Counter(t)

            def weight(x):
                def share(sign):
                    return max(
                        0,
                        min(
                            1,
                            mp.mpf(m - sum(n for y, n in count.items() if sign * (y - x) > 0))
                            / count[x],
                        ),
                    )

                return share(1) - share(-1)

            weights = list(map(weight, t))
            out.extend(mp.fdot(c, weights) / (3 * m) for c in cols)
        record(key, out)
    for key, name in [("ICC", "VocabGrowth"), ("Scoring", "sleep_disorder_df")]:
        cols = sample(name)
        n = len(cols[0])
        k = len(cols)
        b = k * var(list(map(mean, zip(*cols))))
        j = n * var(list(map(mean, cols)))
        e = (sum(map(ss, cols)) / (n - 1) - b) / (k - 1)
        w = (j + (n - 1) * e) / n
        record(
            key,
            [
                (b - w) / (b + (k - 1) * w),
                (b - e) / (b + (k - 1) * e + k * (j - e) / n),
                (b - e) / (b + (k - 1) * e),
                1 - w / b,
                (b - e) / (b + (j - e) / n),
                1 - e / b,
            ],
        )


def agreement():
    def limits(value, se):
        z = zcrit() * se
        return [value, se, value - z, value + z]

    def kappa(table, power):
        n = sum(table)
        p = table.rows
        freq = table / n
        w = matrix(
            p, lambda i, j: 1 - (mp.mpf(abs(i - j)) / (p - 1)) ** power if power else int(i == j)
        )
        a = freq * mp.ones(p, 1)
        b = freq.T * mp.ones(p, 1)
        expected = (a.T * w * b)[0]
        value = (mp.fdot(freq, w) - expected) / (1 - expected)
        u = w * b
        v = w.T * a
        grad = matrix(p, lambda i, j: (w[i, j] + (value - 1) * (u[i] + v[j])) / (1 - expected))
        center = mp.fdot(freq, grad)
        return limits(value, mp.sqrt(mp.fdot(freq, [(x - center) ** 2 for x in grad]) / n))

    paired = Counter(zip(*sample("schizophrenia2")))
    record("Kappa", kappa(matrix(2, lambda i, j: paired[i, j]), 0), ["lower", "upper"])
    h, w, n = sample("SexualFun")
    pairs = dict(zip(zip(h, w), n))
    t = matrix(4, lambda i, j: pairs[i + 1, j + 1])
    record(
        "Weighted",
        kappa(t, 1) + kappa(t, 2),
        ["linearLo", "linearHi", "quadraticLo", "quadraticHi"],
    )
    g, _, x, *_ = sample("NeuroCog")
    a = [v for v, i in zip(x, g) if i == 1]
    b = [v for v, i in zip(x, g) if i != 1]
    wins = [[mp.mpf(int(i > j)) + mp.mpf(int(i == j)) / 2 for j in b] for i in a]
    u = list(map(mean, wins))
    v = list(map(mean, zip(*wins)))
    record("ROC", limits(mean(u), mp.sqrt(var(u) / len(a) + var(v) / len(b))), ["lower", "upper"])
