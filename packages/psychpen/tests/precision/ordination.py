"""Compare all PCA and CCA outputs with separate mpmath and base R solutions."""

import json
from pathlib import Path
from subprocess import check_output

from mpmath import mp

data = [
    [2, 5, 4, 7, 1, 3, 4, 8, 6],
    [9, 7, 4, 1, 2, 6, 9, 3, 4],
    [2, 8, 6, 8, 2, 3, 4, 6, 6],
    [5, 2, 1, 5, 7, 4, 3, 6, 7],
    [4, 6, 3, 8, 3, 5, 5, 3, 4],
]
n, p, q = len(data[0]), 3, 2
m = n - 1


def orientation(w):
    return mp.diag([mp.sign(max(w[:, j], key=abs)) for j in range(w.cols)])


def reference(precision):
    with mp.workdps(precision):
        a = mp.matrix([[v - mp.fsum(row) / n for v in row] for row in data]).T
        z = a * mp.diag([mp.sqrt(m) / mp.norm(a[:, j]) for j in range(p + q)])
        results = []
        for x in (z[:, :p], a[:, :p]):
            _, s, v = mp.svd(x)
            weights = v.T * orientation(v.T)
            values = [v**2 / m for v in s]
            explained = [v / sum(values) for v in values]
            cumulative = [sum(explained[: j + 1]) for j in range(p)]
            results.extend(
                [
                    x.T * x / m,
                    values,
                    explained,
                    cumulative,
                    weights,
                    weights * mp.diag(s / mp.sqrt(m)),
                    x * weights,
                ]
            )
        x, y = z[:, :p], z[:, p:]
        left = mp.cholesky(x.T * x / m) ** -1
        right = mp.cholesky(y.T * y / m) ** -1
        u, rho, v = mp.svd(left * x.T * y * right.T / m)
        wx, wy = left.T * u, right.T * v.T
        flip = orientation(wx)
        results.append(rho)
        for k in range(q):
            wilks = mp.fprod(1 - rho[j] ** 2 for j in range(k, q))
            chi = -(m - mp.mpf(p + q + 1) / 2) * mp.log(wilks)
            df = (p - k) * (q - k)
            tail = mp.gammainc(df / 2, chi / 2, mp.inf, regularized=True)
            results.append([wilks, chi, df, tail])
        for source, weight, opposite in ((x, wx, y * wy), (y, wy, x * wx)):
            scores = source * weight * flip
            cross = source.T * opposite * flip / m
            redundancy = [mp.norm(cross[:, j]) ** 2 / source.cols for j in range(q)]
            results.extend(
                [weight * flip, source.T * scores / m, cross, redundancy, scores]
            )
        return [value for result in results for value in result]


columns = ",".join(f"c({','.join(map(str, row))})" for row in data)
code = (
    f"d <- cbind({columns})\n"
    + """
x <- d[, 1:3]
y <- d[, 4:5]
emit <- function(...) for (a in list(...)) cat(sprintf("%.17g ", as.vector(t(a))))
flip <- function(w) apply(w, 2, function(v) sign(v[which.max(abs(v))]))
for (standardize in c(TRUE, FALSE)) {
    f <- prcomp(x, scale. = standardize)
    w <- f$rotation %*% diag(flip(f$rotation))
    e <- f$sdev^2
    emit(if(standardize) cor(x) else cov(x), e, e/sum(e), cumsum(e/sum(e)), w,
         w %*% diag(f$sdev), f$x %*% diag(flip(f$rotation)))
}
x <- scale(x)
y <- scale(y)
f <- cancor(x,y)
m <- nrow(x) - 1
r <- f$cor
emit(r)
for (k in seq_along(r)) {
    lambda <- prod(1 - r[k:length(r)]^2)
    chi <- -(m - (ncol(x) + ncol(y) + 1)/2) * log(lambda)
    df <- (ncol(x)-k+1)*(ncol(y)-k+1)
    emit(lambda, chi, df, pchisq(chi, df, lower.tail=FALSE))
}
wx <- f$xcoef[,1:2] * sqrt(m)
signs <- diag(flip(wx))
wx <- wx %*% signs
wy <- f$ycoef %*% signs * sqrt(m)
summarize <- function(a,w,b) {
    s <- a %*% w
    cross <- cor(a,b)
    emit(w, cor(a,s), cross, colMeans(cross^2), s)
}
summarize(x, wx, y %*% wy)
summarize(y, wy, x %*% wx)
"""
)

js = (
    f"const data = {json.dumps(data)}\n"
    + """
import {principalComponents,canonicalCorrelation} from './src/ordination.ts'
const x = data.slice(0,3), y = data.slice(3)
const values = []
for (const matrix of ['correlation','covariance']) {
  const r = principalComponents(x, {matrix})
  values.push(r.matrix, r.eigenvalues, r.explained, r.cumulative, r.weights, r.loadings, r.scores)
}
const r = canonicalCorrelation(x,y)
values.push(r.correlations, r.tests.map(t=>[t.lambda,t.chiSquare,t.df,t.p]))
for (const s of [r.x,r.y]) values.push(s.weights,s.structure,s.crossLoadings,s.redundancy,s.scores)
console.log(JSON.stringify(values.flat(Infinity)))
"""
)
r = check_output(["Rscript", "--vanilla", "-e", code], text=True)
node = check_output(
    ["node", "--input-type=module", "-e", js],
    cwd=Path(__file__).resolve().parents[2],
    text=True,
)
mp.dps = 150
low, high = reference(100), reference(150)
assert len(low) == len(high)
assert max(abs(a - b) for a, b in zip(low, high)) < mp.mpf("1e-85")
for name, result in [
    ("PsychPen", json.loads(node)),
    ("R", list(map(float, r.split()))),
]:
    assert len(result) == len(high)
    errors = [abs(v - ref) / max(1, abs(ref)) for v, ref in zip(result, high)]
    print(name, len(high), "values, maximum scaled error", mp.nstr(max(errors), 4))
    assert max(errors) <= mp.mpf("1e-12")
