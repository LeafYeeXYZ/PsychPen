"""Check ML estimates and information at exactly reproduced population moments.

以精确再现的总体矩核对 ML 参数估计和信息矩阵。
"""

import json
import subprocess
from pathlib import Path

from mpmath import mp


package = Path(__file__).resolve().parents[2]
items = "abcdefghi"
traits = "ABC"
methods = "UVW"
groups = {f: list(items[i * 3:i * 3 + 3]) for i, f in enumerate(traits)}
cross = {m: list(items[i::3]) for i, m in enumerate(methods)}


def reference(kind, digits):
    mp.dps = digits
    values = {}

    def varying(left, op, right, num):
        values[left + op + right] = mp.mpf(num) / 16

    for i, num in enumerate([11, 9, 12, 10, 12, 9, 11, 13, 10]):
        varying(traits[i // 3], "=~", items[i], num)
        varying(items[i], "~~", items[i], 8)
    if kind == "secondOrder":
        for trait, num in zip(traits, [14, 10, 12]):
            varying(trait, "~", "G", num)
    else:
        for i, num in enumerate([5, 7, 4, 8, 6, 5, 4, 7, 6]):
            varying("G" if kind == "bifactor" else methods[i % 3], "=~", items[i], num)
    if kind in ("method", "mtmm"):
        for names, num in [(traits, 4), (methods, 2)]:
            if names == methods and kind == "method":
                continue
            for i, name in enumerate(names):
                for other in names[i + 1:]:
                    varying(name, "~~", other, num)

    def covariance(*params):
        x = dict(zip(values, params))
        a, b = mp.zeros(9, 3), mp.zeros(9, 3)
        for i, item in enumerate(items):
            a[i, i // 3] = x[traits[i // 3] + "=~" + item]
            b[i, i % 3] = x.get(methods[i % 3] + "=~" + item, 0)
        sigma = mp.diag([x[v + "~~" + v] for v in items])
        for load, names in [(a, traits), (b, methods)]:
            phi = mp.eye(3)
            for i in range(3):
                for j in range(i + 1, 3):
                    phi[i, j] = phi[j, i] = x.get(names[i] + "~~" + names[j], 0)
            sigma += load * phi * load.T
        if kind in ("secondOrder", "bifactor"):
            g = (a * mp.matrix([x[f + "~G"] for f in traits]) if kind == "secondOrder"
                 else mp.matrix([x["G=~" + v] for v in items]))
            sigma += g * g.T
        return sigma

    theta = list(values.values())
    sigma = covariance(*theta)
    mp.cholesky(sigma)
    # At S = Sigma the score vanishes and expected and observed information agree.
    # Every entry is at most quadratic in a single parameter, so central differences are exact.
    inv = sigma ** -1
    directions = []
    for i in range(len(theta)):
        step = [int(j == i) for j in range(len(theta))]
        plus = covariance(*(v + h for v, h in zip(theta, step)))
        minus = covariance(*(v - h for v, h in zip(theta, step)))
        directions.append(inv * (plus - minus) / 2)
    fisher = mp.matrix([[256 * mp.fdot(a, b.T) for a in directions] for b in directions])
    mp.cholesky(fisher)
    vcov = fisher ** -1
    return sigma, {k: (v, mp.sqrt(vcov[i, i])) for i, (k, v) in enumerate(values.items())}


node = """
import { fitMeasurement } from './src/sem.ts'
import { readFileSync } from 'node:fs'
const {data, options} = JSON.parse(readFileSync(0,'utf8'))
const {fit} = fitMeasurement(data, options)
if (!fit.diagnostics.proper || !fit.diagnostics.identified || fit.fit.srmr > 1e-12)
  throw new Error('Invalid solution')
console.log(JSON.stringify(Object.fromEntries(fit.parameters.filter(t => !t.fixed)
  .map(t => [t.lhs+t.op+t.rhs,[t.estimate,t.se]]))))
"""
r = """
args <- commandArgs(TRUE)
S <- matrix(as.numeric(args[-1]), 9, dimnames=list(letters[1:9], letters[1:9]))
fit <- lavaan::cfa(args[1], sample.cov=S, sample.nobs=512, sample.cov.rescale=FALSE,
                   std.lv=TRUE, orthogonal=TRUE)
stopifnot(lavaan::lavInspect(fit, "converged"))
tab <- lavaan::parameterEstimates(fit)
for (i in which(tab$se>0)) {
  key <- with(tab[i,], if (lhs=="G" && rhs %in% LETTERS[1:3]) paste0(rhs,"~G") else paste0(lhs,op,rhs))
  cat(key, sprintf("%.17g", c(tab$est[i], tab$se[i])), "\\n")
}
"""


def check(kind):
    low, first = reference(kind, 100)
    high, expected = reference(kind, 150)
    for a, b in zip(low, high):
        assert a == b
    for k, pair in expected.items():
        for a, b in zip(first[k], pair):
            assert abs(a - b) <= abs(b) * mp.mpf("1e-30")
    options = dict(kind=kind, estimator="ML", factors=groups)
    syntax = ["A =~ a+b+c", "B =~ d+e+f", "C =~ g+h+i"]
    if kind == "secondOrder":
        syntax.append("G =~ A+B+C")
    elif kind == "bifactor":
        syntax.append("G =~ a+b+c+d+e+f+g+h+i")
    else:
        options["methods"] = cross
        syntax.extend(["U =~ a+d+g", "V =~ b+e+h", "W =~ c+f+i", "A ~~ B+C", "B ~~ C"])
        if kind == "mtmm":
            syntax.extend(["U ~~ V+W", "V ~~ W"])
    data = dict(variables=list(items), n=512, divisor="n",
                covariance=[list(map(float, row)) for row in high.tolist()])
    pp = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", node],
                    cwd=package, input=json.dumps(dict(data=data, options=options)), text=True))
    output = subprocess.check_output(["Rscript", "--vanilla", "-e", r, "\n".join(syntax),
                                      *[str(float(v)) for v in high]], text=True)
    lavaan = {k: (float(v), float(se)) for k, v, se in map(str.split, output.splitlines())}
    for engine, result in [("PsychPen", pp), ("R", lavaan)]:
        assert result.keys() == expected.keys(), result.keys() ^ expected.keys()
        errors = {f"{key} {index}": float(abs(x-y)/max(1, abs(y)))
                  for key in expected for index, (x, y) in enumerate(zip(result[key], expected[key]))}
        failed = {k: v for k, v in errors.items() if v > 1e-12}
        print(kind, engine, len(errors)-len(failed), "/", len(errors), "max", max(errors.values()))
        if failed:
            print("Errors above limit (0 estimate, 1 SE)", failed)
        if engine == "PsychPen":
            assert not failed
    print(kind, "maximum absolute difference from R",
          max(abs(x-y) for k in pp for x, y in zip(pp[k], lavaan[k])))


for design in ["secondOrder", "bifactor", "method", "mtmm"]:
    check(design)


def binary_reference(digits):
    mp.dps = digits
    # For median splits, P(++ ) = 1/4 + asin(rho)/(2 pi).
    g2 = mp.sin(mp.pi / 32)
    within = mp.sin(3 * mp.pi / 32)
    s2 = within - g2
    variance = 9 + 18 * within + 54 * g2
    return [mp.sqrt(s2), mp.sqrt(g2), mp.sqrt(g2 / s2), 81*g2 / variance,
            (81*g2 + 27*s2) / variance, g2 / within]


ordinal_r = """
X <- as.matrix(expand.grid(rep(list(c(-1,1)), 9)))
counts <- rep(16, nrow(X))
for (i in 2:9) for (j in 1:(i-1))
  counts <- counts + X[,i]*X[,j]*ifelse((i-1)%/%3 == (j-1)%/%3, 3, 1)
data <- as.data.frame(X[rep(seq_len(nrow(X)), counts),])
names(data) <- letters[1:9]
fit <- function(g) {
  m <- paste("A =~ a+b+c\nB =~ d+e+f\nC =~ g+h+i\nG =~", g)
  result <- lavaan::cfa(m, data=data, std.lv=TRUE, orthogonal=TRUE,
                        ordered=names(data), estimator="WLSMV")
  stopifnot(lavaan::lavInspect(result,"converged"))
  p <- lavaan::parameterEstimates(result)
  p$est[p$op=="=~"]
}
bi <- fit("a+b+c+d+e+f+g+h+i")
so <- fit("A+B+C")
cat(sprintf("%.17g", c(bi[1], bi[10], so[10])))
"""
a, b = binary_reference(100), binary_reference(150)
for x, y in zip(a, b):
    assert abs(x - y) <= abs(y) * mp.mpf("1e-30")
observed = list(map(float, subprocess.check_output(
    ["Rscript", "--vanilla", "-e", ordinal_r], text=True).split()))
assert len(observed) == 3
print("WLSMV reference", list(map(float, b)))
print("WLSMV lavaan loading differences", [float(abs(x-y)) for x, y in zip(observed, b)])
