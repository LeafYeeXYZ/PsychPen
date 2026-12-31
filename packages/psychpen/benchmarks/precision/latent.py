"""Derive ML and robust MLR estimates from likelihood scores grouped by missingness pattern.

按缺失模式汇总似然得分，计算极大似然估计（ML）和稳健极大似然估计（MLR）。
"""

import csv
from collections import Counter, defaultdict
from pathlib import Path

from common import chi, cross, matrix, mean, newton, record, sample
from mpmath import mp
from structural import latent


def diagnostics(S0, S, L, P, n, W, V, gradient):
    # Profile out the freely estimated terms using the expected Fisher information.
    def release(D, scale):
        weight = W * D * W
        cross = n * mp.matrix(gradient(mp.zeros(S.rows, 1), weight, L, P))
        info = n * mp.fdot(D, weight) / 2 - mp.fdot(cross, V * cross)
        assert info > 0
        score = n * mp.fdot(S0 - S, weight) / 2
        epc = score / info
        return [score * epc, epc, epc * scale]

    loading = mp.zeros(L.rows, L.cols)
    loading[8, 0] = 1
    change = loading * P * L.T
    covariance = mp.zeros(S.rows)
    covariance[6, 7] = covariance[7, 6] = 1
    theta = S - L * P * L.T
    residual = S0[6, 7] - S[6, 7]
    values = [
        *release(change + change.T, mp.sqrt(P[0, 0] / S[8, 8])),
        *release(covariance, 1 / mp.sqrt(theta[6, 6] * theta[7, 7])),
        S[6, 7],
        residual,
        residual / mp.sqrt(S0[6, 6] * S0[7, 7]),
    ]
    path = Path(__file__).resolve().parents[1] / "results/sem-diagnostics.csv"
    saved = list(csv.DictReader(path.read_text().splitlines()))
    assert len(values) == len(saved)
    for row, value in zip(saved, values):
        assert mp.nstr(value, 40) == row["reference"], (row["field"], value)


def indices(x, df, base, df0, n):
    return [
        x,
        df,
        chi(x, df),
        1 - (x - df) / (base - df0),
        1 - (x - df) * df0 / ((base - df0) * df),
        mp.sqrt((x - df) / (n * df)),
    ]


def continuous(missing):
    cols = sample("bfiAll" if missing else "HS1939")
    p = len(cols)
    I = range(p)
    n = len(cols[0])
    blocks = [0] * p if missing else [i // 3 for i in I]
    q = max(blocks) + 1
    free = [i for i in I if i != blocks.index(blocks[i])]
    phi = [(i, j) for i in range(q) for j in range(i + 1)]
    pairs = [(i, j) for i in I for j in range(i + 1)]
    bypattern = defaultdict(list)
    for row in zip(*cols):
        used = tuple(i for i, v in enumerate(row) if mp.isfinite(v))
        bypattern[used].append(tuple(row[i] for i in used))
    patterns = []
    for used, rows in bypattern.items():
        data = list(zip(*rows))
        patterns.append(
            (used, Counter(rows), len(rows), mp.matrix(list(map(sum, data))), cross(data))
        )
    mu = []
    diag = []
    independent = trace0 = 0
    for col in cols:
        v = [x for x in col if mp.isfinite(x)]
        m = mean(v)
        r = [(x - m) ** 2 for x in v]
        s = mean(r)
        mu.append(m)
        diag.append(s)
        independent += len(v) * (1 + mp.log(2 * mp.pi * s))
        trace0 += (mean([x * x for x in r]) / s**2 + 1) / 2

    def implied(z, saturated):
        if saturated:
            S = mp.zeros(p)
            for (i, j), v in zip(pairs, z[p:]):
                S[i, j] = S[j, i] = v
            return S, None, None
        L = mp.zeros(p, q)
        P = mp.zeros(q)
        for i in I:
            L[i, blocks[i]] = 1
        for i, v in zip(free, z[p:]):
            L[i, blocks[i]] = v
        for (i, j), v in zip(phi, z[p + len(free) :]):
            P[i, j] = P[j, i] = v
        return L * P * L.T + mp.diag(z[-p:]), L, P

    def gradient(u, A, L, P):
        if L is None:
            return [*u, *[A[i, j] / (1 + int(i == j)) for i, j in pairs]]
        B = A * L
        C = B * P
        H = L.T * B
        return [
            *u,
            *[C[i, blocks[i]] for i in free],
            *[H[i, j] / (1 + int(i == j)) for i, j in phi],
            *[A[i, i] / 2 for i in I],
        ]

    def evaluate(z, saturated, details=False):
        S, L, P = implied(z, saturated)
        g = mp.zeros(p, 1)
        A = mp.zeros(p)
        loss = 0
        scores = []
        for idx, counts, m, t, B in patterns:
            r = len(idx)
            mu0 = mp.matrix([z[i] for i in idx])
            V = matrix(r, lambda i, j: S[idx[i], idx[j]])
            W = V**-1
            if details:
                loss += m * (r * mp.log(2 * mp.pi) + mp.log(mp.det(V)))
                for row, count in counts.items():
                    d = mp.matrix(row) - mu0
                    w = W * d
                    loss += count * mp.fdot(d, w)
                    vec = mp.zeros(p, 1)
                    M = mp.zeros(p)
                    for j, a in enumerate(idx):
                        vec[a] = w[j]
                        for k, b in enumerate(idx):
                            M[a, b] = w[j] * w[k] - W[j, k]
                    scores.append([v * mp.sqrt(count) for v in gradient(vec, M, L, P)])
            else:
                u = W * (t - m * mu0)
                H = W * (B - t * mu0.T - mu0 * t.T + m * mu0 * mu0.T) * W - m * W
                for j, a in enumerate(idx):
                    g[a] += u[j]
                    for k, b in enumerate(idx):
                        A[a, b] += H[j, k]
        if details:
            return loss, cross(list(zip(*scores)))
        return gradient(g, A, L, P)

    def solve(start, saturated=False):
        def score(*z):
            return evaluate(z, saturated)

        z = list(newton(score, start))
        info = -mp.jacobian(score, z)
        info = (info + info.T) / 2
        mp.cholesky(info)
        inv = info**-1
        loss, J = evaluate(z, saturated, True)
        return z, loss, mp.fdot(inv, J), inv * J * inv

    if missing:
        init = [diag[i] if i == j else mp.zero for i, j in pairs]
        # Complete records give a positive definite starting covariance.
        for idx, _, m, t, B in patterns:
            if len(idx) == p:
                init = [(B[i, j] - t[i] * t[j] / m) / m for i, j in pairs]
        sat, loss0, trace, _ = solve(mu + init, True)
        S0 = implied(sat, True)[0]
        mu0 = sat[:p]
    else:
        _, _, _, t, B = patterns[0]
        S0 = (B - t * t.T / n) / n
        W = S0**-1
        loss0 = n * (p * (1 + mp.log(2 * mp.pi)) + mp.log(mp.det(S0)))
        dev = [mp.matrix(row) - mp.matrix(mu) for row in zip(*cols)]
        trace = (mean([mp.fdot(d, W * d) ** 2 for d in dev]) + p) / 2
    init = mu + ([1, 0.9, 0.7, 0.65] if missing else [0.55, 0.73, 1.1, 0.93, 1.18, 1.08])
    init += [1.4] if missing else [0.8, 0.4, 1, 0.25, 0.18, 0.4]
    init += [
        s * (1 - r * r)
        for s, r in zip(
            diag,
            [0.82, 0.80, 0.72, 0.55, 0.50]
            if missing
            else [0.77, 0.42, 0.58, 0.85, 0.86, 0.84, 0.57, 0.72, 0.67],
        )
    ]
    z, loss, tr, robust = solve(init)
    S, L, P = implied(z, False)
    mp.cholesky(P)
    assert min(z[-p:]) > 0
    df0 = p * (p - 1) // 2
    df = p * (p + 3) // 2 - len(z)
    std = [L[i, b] * mp.sqrt(P[b, b] / S[i, i]) for i, b in enumerate(blocks)]
    raw = loss - loss0
    base = independent - loss0
    stats = indices(raw * df / (trace - tr), df, base * df0 / (trace - trace0), df0, n)

    def loadings(V):
        return [*std, *z[p : p + len(free)], *[mp.sqrt(V[p + i, p + i]) for i in range(len(free))]]

    residual = sum((S0[i, j] - S[i, j]) ** 2 / (S0[i, i] * S0[j, j]) for i, j in pairs)
    k = len(z) - p
    moments = len(pairs)
    if missing:
        residual += sum((mu0[i] - z[i]) ** 2 / S0[i, i] for i in I)
        k += p
        moments += p
    fit = [mp.sqrt(residual / moments), loss + 2 * k, loss + mp.log(n) * k]
    record("FIML" if missing else "CFA", stats + fit + loadings(robust), "all")
    if not missing:
        # Expected Fisher information for the conventional ML standard errors.
        W = S**-1

        def expected(*params):
            V, L, P = implied(params, False)
            return gradient(W * (mp.matrix(params[:p]) - mp.matrix(mu)), W * (V - S) * W, L, P)

        fisher = mp.jacobian(expected, z) * n
        V = fisher**-1
        diagnostics(S0, S, L, P, n, W, V, gradient)
        record("CFAml", indices(raw, df, base, df0, n) + fit + loadings(V), "all")
        start = p + len(free)
        block = slice(start, start + len(phi))
        for order in ("ABC", "ACB"):
            values = latent(order, P, V[block, block], raw)
            record("SEM" + order, values, values.keys() - {"df"})

    return P, raw, trace - tr


def complete():
    return continuous(False)


def incomplete():
    return continuous(True)
