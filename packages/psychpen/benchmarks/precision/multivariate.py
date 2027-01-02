"""Independent checks on the same constructed rows and stratified folds."""

import csv
import json
import sys
from itertools import combinations

from mpmath import mp


def center(x):
    means = mp.matrix([[mp.fsum(col) / x.rows for col in x.T.tolist()]])
    return means, x - mp.ones(x.rows, 1) * means


def scale(x):
    z = center(x)[1]
    return z * mp.diag([mp.sqrt((x.rows - 1) / mp.fdot(c, c)) for c in z.T.tolist()])


def pca(z):
    values, vectors = mp.eigsy(z.T * z / (z.rows - 1))
    w = vectors[:, 3]
    w *= mp.sign(max(w, key=abs))
    return list(reversed(list(values))) + [w[0] * mp.sqrt(values[3]), (z * w)[0]]


def cca(z):
    x, y = z[:, :2], z[:, 2:]
    a = x * mp.cholesky(x.T * x).T**-1
    b = y * mp.cholesky(y.T * y).T**-1
    left, rho, right = mp.svd(a.T * b)
    lam = mp.fprod(1 - r**2 for r in rho)
    chi = -(z.rows - mp.mpf("3.5")) * mp.log(lam)
    tail = (1 + chi / 2) * mp.exp(-chi / 2)
    rx = mp.norm(x.T * b * right[0, :].T)**2 / (2 * (z.rows - 1))
    ry = mp.norm(y.T * a * left[:, 0])**2 / (2 * (z.rows - 1))
    return [*rho, lam, chi, tail, rx, ry]


def clusters(z, groups):
    points = z.tolist()
    sets = [[x for x, g in zip(points, groups) if g == level] for level in range(1, 4)]
    sizes = list(map(len, sets))
    centers = [center(mp.matrix(group))[0] for group in sets]
    widths, within = [], []
    for x, g in zip(points, groups):
        k = g - 1
        distances = [mp.fsum(mp.norm([u - v for u, v in zip(x, y)]) for y in group)
                     for group in sets]
        a = distances[k] / (sizes[k] - 1)
        b = min(distances[j] / sizes[j] for j in range(3) if j != k)
        assert a < b
        widths.append((b - a) / b)
        within.append(mp.norm(mp.matrix([x]) - centers[k])**2)
    # At the three-cluster cut the planted groups are known. Use centroid
    # distances to find the last two Ward merges without a linkage recurrence.
    _, i, j = min((mp.norm(centers[i] - centers[j]), i, j)
                  for i, j in combinations(range(3), 2))
    last = (centers[i] + centers[j]) / 2 - centers[3-i-j]
    height = mp.sqrt(mp.mpf(4) * sizes[0] / 3) * mp.norm(last)
    return [0, *sizes, mp.fsum(widths) / z.rows], mp.fsum(within), height


def classify(x, groups, folds, quadratic):
    def predict(held):
        samples = [[row for row, g, f in zip(x, groups, folds) if f != held and g == k]
                   for k in range(1, 4)]
        counts = list(map(len, samples))
        means, residuals = zip(*(center(mp.matrix(sample)) for sample in samples))
        grams = [r.T * r for r in residuals]
        pooled = sum(grams) / (sum(counts) - len(counts))
        models = []
        for n, mean, gram in zip(counts, means, grams):
            cov = gram / (n - 1) if quadratic else pooled
            models.append((mean, cov**-1, n / mp.sqrt(mp.det(cov))))
        for i, row in enumerate(x):
            if held and folds[i] != held:
                continue
            probs = []
            for mean, inv, weight in models:
                delta = mp.matrix([row]) - mean
                probs.append(weight * mp.exp(-(delta * inv * delta.T)[0] / 2))
            yield i, [p / sum(probs) for p in probs]

    def accuracy(predictions):
        return sum(groups[i] == 1 + p.index(max(p)) for i, p in predictions.items()) / mp.mpf(len(x))

    training = dict(predict(0))
    cv = dict(pair for fold in range(1, 6) for pair in predict(fold))
    return [accuracy(training), accuracy(cv), *training[0][:2], *cv[0][:2]]


def reference(rows, precision):
    mp.dps = precision
    groups = [row[6] for row in rows]
    folds = [row[7] for row in rows]
    z = scale(mp.matrix(rows)[:, :4])
    summary, within, height = clusters(scale(mp.matrix(rows)[:, 4:6]), groups)
    x = [row[:4] for row in rows]
    return {
        "PCA": pca(z), "CCA": cca(z),
        "KMeansMulti": [*summary, within], "Hierarchical": [*summary, height],
        "LDA": classify(x, groups, folds, False), "QDA": classify(x, groups, folds, True),
    }


with open("sample.csv") as f:
    rows = [list(map(int, row)) for row in csv.reader(f)]
observed = json.load(sys.stdin)
first, refs = [reference(rows, digits) for digits in (100, 150)]
assert observed.keys() == refs.keys()
errors = [[], []]
table = [["method", "field", "reference"]]
for name, values in refs.items():
    fields, *outputs = observed[name]
    assert len(fields) == len(values) and len(outputs) == 2
    for i, value in enumerate(values):
        assert abs(first[name][i] - value) <= abs(value) * mp.mpf("1e-30")
        for engine, output in enumerate(outputs):
            assert len(output) == len(values)
            error = abs(output[i] - value) / max(1, abs(value))
            errors[engine].append(error)
            if isinstance(value, int):
                assert output[i] == value
            if fields[i] == "p":
                assert abs(mp.log(output[i]) - mp.log(value)) < mp.mpf("1e-12")
            assert error <= mp.mpf("1e-12"), (name, i, engine, error)
        table.append([name, fields[i], mp.nstr(value, 100)])
with open("multivariate-precision.csv", "w") as out:
    csv.writer(out, lineterminator="\n").writerows(table)
print(len(errors[0]), "checks, max scaled error (PsychPen, R):",
      *(mp.nstr(max(e), 5) for e in errors))
