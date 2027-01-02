"""Check full-sample and held-out classifications against bivariate densities and MASS."""

import json
from decimal import Decimal as D, localcontext
from pathlib import Path
from subprocess import check_output

x = [3, 0, 5, 6, 4, 2, 2, 1, 5, 8, 4, 7, 3, 7, 5]
y = [6, 0, 2, 1, 4, 1, 5, 1, 6, 5, 1, 8, 2, 2, 1]
groups = list("ZARRAAZAZRAZZAR")
levels = list(dict.fromkeys(groups))
folds = [4, 4, 4, 3, 2, 3, 1, 1, 3, 2, 2, 1, 2, 3, 1]


def density(i, method, prior, held_out):
    train = [j for j, fold in enumerate(folds) if not held_out or fold != folds[i]]
    rows = [[j for j in train if groups[j] == label] for label in levels]
    counts = list(map(len, rows))
    mx = [D(sum(x[j] for j in ids))/len(ids) for ids in rows]
    my = [D(sum(y[j] for j in ids))/len(ids) for ids in rows]
    weights = []
    for g, size in enumerate(counts):
        included = [g] if method == 'qda' else range(len(rows))
        df = sum(counts[h] - 1 for h in included)

        def covariance(a, b):
            return sum(sum(a[j]*b[j] for j in rows[h]) -
                       D(sum(a[j] for j in rows[h])) * sum(b[j] for j in rows[h]) / counts[h]
                       for h in included) / df

        a, b, c = covariance(x, x), covariance(y, y), covariance(x, y)
        det = a*b - c*c
        assert a > 0 and det > 0
        u, v = x[i] - mx[g], y[i] - my[g]
        d2 = (b*u*u + a*v*v - 2*c*u*v) / det
        p = D(size)/len(train) if prior == 'empirical' else D(str(prior[g]))
        weights.append(p * (-d2/2).exp() / det.sqrt())
    return [w/sum(weights) for w in weights]


def reference(method, prior, digits):
    with localcontext() as ctx:
        ctx.prec = digits
        return [density(i, method, prior, held_out)
                for held_out in [False, True] for i in range(len(x))]


def mass(method, prior):
    arg = '' if prior == 'empirical' else f', prior=c({",".join(map(str, prior))})'
    code = f"""
    m <- cbind(x=c({','.join(map(str, x))}), y=c({','.join(map(str, y))}))
    g <- factor(c({','.join(map(repr, groups))}), levels=c({','.join(map(repr, levels))}))
    f <- c({','.join(map(str, folds))})
    for (h in 0:4) {{
        fit <- MASS::{method}(m[f != h, ], g[f != h]{arg})
        test <- h == 0 | f == h
        score <- predict(fit, m[test, ])$posterior
        if (h == 0) {{
            cat(sprintf("%.17g", t(score)))
            validation <- score
        }} else validation[test, ] <- score
    }}
    cat(" ", sprintf("%.17g", t(validation)))
    """
    text = check_output(["Rscript", "--vanilla", "-e", code], text=True)
    values = list(map(float, text.split()))
    return [values[i:i+len(levels)] for i in range(0, len(values), len(levels))]


def psychpen(method, prior):
    opts = dict(method=method, folds=4, prior=prior)
    code = f"""
    import {{discriminantAnalysis}} from './src/discriminant.ts'
    console.log(JSON.stringify(discriminantAnalysis({[x, y]}, {groups}, {json.dumps(opts)})))
    """
    result = json.loads(check_output(
        ["node", "--input-type=module", "-e", code], cwd=Path(__file__).resolve().parents[2]))
    assert result["foldIds"] == folds
    return result["training"]["probabilities"] + result["validation"]["probabilities"]


def compare(actual, expected):
    errors = []
    assert len(actual) == len(expected)
    for row, target in zip(actual, expected):
        assert len(row) == len(target)
        assert row.index(max(row)) == target.index(max(target))
        errors.extend(abs(D(a) - b) for a, b in zip(row, target))
    return max(errors)


for method in ["lda", "qda"]:
    for prior in ["empirical", [0.2, 0.3, 0.5]]:
        target = reference(method, prior, 100)
        assert compare(reference(method, prior, 60), target) < D("1e-50")
        for engine, run in [("PsychPen", psychpen), ("R / MASS", mass)]:
            error = compare(run(method, prior), target)
            print(method, prior, engine, f"max absolute error {error:.3g}")
            assert error <= D("1e-12")
