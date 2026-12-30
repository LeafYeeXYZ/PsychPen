"""Verify local EFA solutions at 100 and 150 decimal digits of precision.

分别以 100 位和 150 位十进制精度核对探索性因素分析的局部解。
"""

import json
import sys

from common import cross, folder, matrix, mean
from mpmath import mp
from ordinal import pair, thresholds


def correlations(columns, poly):
    p = len(columns)
    if poly is None:
        centered = []
        for col in columns:
            m = mean(col)
            centered.append([v - m for v in col])
        sums = cross(centered)
        return matrix(p, lambda i, j: sums[i, j] / mp.sqrt(sums[i, i] * sums[j, j]))
    cuts = list(map(thresholds, columns))
    codes = []
    for c in columns:
        levels = {v: i for i, v in enumerate(sorted(set(c)))}
        codes.append([levels[v] for v in c])
    x, w = mp.gauss_quadrature(64 if mp.dps == 100 else 96, "legendre")
    rule = [((t + 1) / 2, v / 2) for t, v in zip(x, w)]
    r = mp.eye(p)
    for i in range(p):
        for j in range(i):
            r[i, j] = r[j, i] = pair(
                codes[i], codes[j], cuts[i], cuts[j], rule, start=poly[i][j], influence=False
            )
    return r


def minimum(score, start):
    # Use the reported solution only to select the local optimum. Recompute the
    # gradient and differentiate it numerically in unconstrained coordinates.
    root = mp.findroot(score, tuple(start), tol=mp.mpf("1e-55"))
    assert max(map(abs, score(*root))) < mp.mpf("1e-50")
    h = mp.jacobian(score, root)
    assert mp.norm(h - h.T) < mp.mpf("1e-40")
    mp.cholesky((h + h.T) / 2)
    return root


def observed_roots(r):
    # Parallel analysis uses one-factor MINRES communalities on the diagonal.
    values, vectors = mp.eigsy(r)
    p = r.rows

    def score(*l):
        return [sum((l[i] * l[j] - r[i, j]) * l[j] for j in range(p) if i != j)
                for i in range(p)]

    load = minimum(score, vectors[:, p - 1] * mp.sqrt(values[p - 1] - 1))
    assert all(0 < v**2 < mp.mpf(".995") for v in load)
    reduced = r - mp.diag([1 - v**2 for v in load])
    return list(values)[::-1], list(mp.eigsy(reduced, eigvals_only=True))[::-1]


def extract(r, k, ml, seed):
    p = r.rows

    def spectral(psi):
        m = r - mp.diag(psi)
        if ml:
            inv = mp.diag([1 / mp.sqrt(v) for v in psi])
            m = inv * m * inv
        e, u = mp.eigsy(m)
        assert e[p - k] > max(0, e[p - k - 1])
        load = u[:, p - k :] * mp.diag([mp.sqrt(x) for x in e[p - k :]])
        return mp.diag([mp.sqrt(v) for v in psi]) * load if ml else load

    def score(*psi):
        load = spectral(psi)
        model = load * load.T + mp.diag(psi)
        delta = model - r
        if ml:
            inv = model**-1
            delta = inv * delta * inv
        return [delta[i, i] for i in range(p)]

    psi = minimum(score, [row[2] for row in seed["items"]])
    assert all(mp.mpf(".005") < v < 1 for v in psi)
    load = spectral(psi)
    delta = load * load.T + mp.diag(psi) - r
    assert mp.norm(delta * (mp.diag(psi)**-1 if ml else mp.eye(p)) * load) < mp.mpf("1e-45")
    assert max(abs(delta[i, i]) for i in range(p)) < mp.mpf("1e-45")
    return load


def normalize(a):
    d = mp.diag([mp.norm(a[i, :]) for i in range(a.rows)])
    return d, d**-1 * a


def rotate(a, method, seed):
    p, k = a.rows, a.cols
    orth = method == "varimax"
    d, x = normalize(a) if orth else (mp.eye(p), a)
    start = (a.T * a)**-1 * a.T * mp.matrix(seed["loadings"])
    start = mp.qr(start)[0] if orth else start.T**-1
    free = [(i, j) for i in range(k) for j in range(k) if i != j and (not orth or i < j)]

    def score(*z, output=False):
        # Cayley transform for orthogonal rotations, unit columns for oblique ones.
        b = mp.eye(k)
        for (i, j), v in zip(free, z):
            b[i, j] = v
            if orth:
                b[j, i] = -v
        if orth:
            inv = b.T**-1
            t = start * b * inv
            load = x * t
        else:
            raw = start * b
            scale = mp.diag([1 / mp.norm(raw[:, j]) for j in range(k)])
            t = raw * scale
            load = x * t.T**-1
        if output:
            return d * load, mp.eye(k) if orth else t.T * t
        grad = mp.matrix(p, k)
        means = [mp.fdot(load[:, j], load[:, j]) / p for j in range(k)]
        for i in range(p):
            row = load[i, :]
            if method == "geominQ":
                w = [v * v + mp.mpf(".01") for v in row]
                geo = mp.root(mp.fprod(w), k)
            for j, v in enumerate(row):
                if orth:
                    grad[i, j] = v * (means[j] - v * v)
                elif method == "oblimin":
                    grad[i, j] = v * sum(row[h]**2 for h in range(k) if h != j)
                else:
                    grad[i, j] = 2 * geo * v / (k * w[j])
        if orth:
            g = (start + t).T * x.T * grad * inv.T
            return [g[i, j] - g[j, i] for i, j in free]
        g = -(load.T * grad * t**-1).T
        normal = mp.diag([mp.fdot(t[:, j], g[:, j]) for j in range(k)])
        projected = start.T * (g - t * normal) * scale
        return [projected[i, j] for i, j in free]

    return score(*minimum(score, [mp.zero] * len(free)), output=True)


def promax(load):
    _, x = normalize(load)
    b = (x.T * x)**-1 * x.T * x.apply(lambda v: v * abs(v)**3)
    v = (b.T * b)**-1
    scale = mp.diag([mp.sqrt(v[j, j]) for j in range(v.rows)])
    return load * b * scale, scale**-1 * v * scale**-1


def statistics(a, phi, msa):
    p, k = a.rows, a.cols
    s = a * phi
    h = [mp.fdot(a[i, :], s[i, :]) for i in range(p)]
    v = [mp.fdot(a[:, j], s[:, j]) for j in range(k)]
    order = sorted(range(k), key=lambda j: -v[j])
    t = matrix(k, lambda i, j: mp.sign(sum(a[:, i])) if i == order[j] else 0)
    return dict(
        loadings=list(a * t), phi=list(t.T * phi * t), structure=list(s * t),
        items=[x for i in range(p) for x in (msa[i], h[i], 1 - h[i])],
        variance=[x for j, i in enumerate(order)
                  for x in (v[i], v[i] / p, sum(v[b] for b in order[:j+1]) / p)],
    )


def tail(x, df):
    return mp.gammainc(mp.mpf(df) / 2, x / 2, mp.inf, regularized=True)


def reference(case):
    columns = [list(map(mp.mpf, c)) for c in case["columns"]]
    k, n, p = case["factors"], len(columns[0]), len(columns)
    r = correlations(columns, case["poly"])
    inv = r**-1
    off = [mp.fdot(r[i, :], r[i, :]) - 1 for i in range(p)]
    partial = [sum(inv[i, j]**2 / (inv[i, i] * inv[j, j]) for j in range(p) if i != j)
               for i in range(p)]
    msa = [a / (a + b) for a, b in zip(off, partial)]
    kmo = sum(off) / (sum(off) + sum(partial))
    null = -mp.log(mp.det(r))
    df0 = p * (p - 1) // 2
    df = df0 - p * k + k * (k - 1) // 2
    adj = n - 1 - mp.mpf(2 * p + 5) / 6
    weight = adj - mp.mpf(2 * k) / 3
    eigen, common = observed_roots(r)
    out = {}
    for method in ["minres", "ml"]:
        seed = case["models"][method]
        load = extract(r, k, method == "ml", seed["none"])
        model = load * load.T
        for i in range(p):
            model[i, i] = 1
        obj = mp.log(mp.det(model)) + null + mp.fdot(model**-1, r) - p
        chi = obj * weight
        fit = [
            k, chi, df, tail(chi, df),
            mp.sqrt(max(0, chi / (df * n) - mp.mpf(1) / (n - 1))),
            1 - max(chi - df, 0) / (null * adj - df0),
            (null / df0 - obj / df) / (null / df0 - 1 / weight),
            mp.norm(model - r) / mp.sqrt(2 * p * (p - 1)),
        ]
        rotations = {"none": (load, mp.eye(k))}
        for rot in ["varimax", "oblimin", "geominQ"]:
            rotations[rot] = rotate(load, rot, seed[rot])
        rotations["promax"] = promax(rotations["varimax"][0])
        for rot, (a, phi) in rotations.items():
            assert mp.norm(a * phi * a.T - load * load.T) < mp.mpf("1e-45")
            out[method, rot] = dict(
                **statistics(a, phi, msa), fit=fit,
                summary=[kmo, null * adj, df0, tail(null * adj, df0)],
                eigen=eigen, common=common,
            )
    return out


def check(case):
    mp.dps = 100
    first = reference(case)
    mp.dps = 150
    second = reference(case)
    worst = (0, "")
    for method, solutions in case["models"].items():
        # Interior principal-axis fixed points satisfy the MINRES equations.
        for rot, actual in solutions.items():
            key = ("minres" if method == "pa" else method, rot)
            for field, rows in actual.items():
                values = sum(rows, []) if isinstance(rows[0], list) else rows
                assert len(values) == len(first[key][field])
                for i, (x, a, b) in enumerate(zip(values, first[key][field], second[key][field])):
                    label = f"{method} {rot} {field}[{i}]"
                    assert abs(a - b) <= abs(a) * mp.mpf("1e-30"), (label, a, b)
                    error = abs(x - a) / max(1, abs(a))
                    discrete = (field == "fit" and i in (0, 2)) or (field == "summary" and i == 2)
                    assert error <= (0 if discrete else mp.mpf("1e-12")), (label, x, a)
                    if field in ("fit", "summary") and i == 3 and a < mp.mpf("1e-8"):
                        if a < sys.float_info.min:
                            assert x == float(a), (label, x, a)
                        else:
                            assert abs(mp.log(x) / mp.log(a) - 1) <= mp.mpf("1e-12"), label
                    worst = max(worst, (error, label))
    print(mp.nstr(worst[0], 5), worst[1], flush=True)


if __name__ == "__main__":
    for case in json.loads((folder / "efa.json").read_text()):
        print(case["name"], "polychoric" if case["poly"] else "Pearson", flush=True)
        check(case)
