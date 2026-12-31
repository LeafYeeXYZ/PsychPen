"""Check paired latent mean contrasts at exactly reproduced longitudinal moments.

以精确再现的纵向样本矩核对配对潜均值差。
"""

import itertools
import json
import subprocess
from pathlib import Path

from mpmath import mp

package = Path(__file__).resolve().parents[2]
columns = ["x1", "x2", "x3", "y1", "y2", "y3"]


def reference(digits):
    mp.dps = digits
    loadings = [1, .75, 1.125]
    # A common score and three common item errors induce within-person covariance.
    basis = mp.zeros(6, 8)
    for i, loading in enumerate(loadings):
        basis[i, 0] = 1.25 * loading
        basis[i + 3, 0] = .625 * loading
        basis[i + 3, 1] = loading
        basis[i, i + 2] = .625
        basis[i + 3, i + 2] = .375
        basis[i + 3, i + 5] = .5

    def moments(b, c, v, w, cov, change, *rest):
        load = mp.zeros(6, 2)
        error = mp.diag(rest[:6])
        for i, loading in enumerate((1, b, c)):
            load[i, 0] = load[i + 3, 1] = loading
            error[i, i + 3] = error[i + 3, i] = rest[6 + i]
        mu = mp.matrix(rest[9:] * 2) + load * mp.matrix([0, change])
        return mu, load * mp.matrix([[v, cov], [cov, w]]) * load.T + error

    params = [.75, 1.125, 1.25**2, 1 + .625**2, 1.25 * .625, .375,
              *([.625**2] * 6), *([.625 * .375] * 3), 0, 1, 2]
    mean, sigma = moments(*params)
    signs = mp.matrix(list(itertools.product((-1, 1), repeat=8)))
    n = signs.rows
    centered = signs * basis.T
    assert centered.T * centered / n == sigma
    assert centered.T * mp.ones(n, 1) == mp.zeros(6, 1)
    mp.cholesky(sigma)
    inv = sigma**-1
    # Every coordinate has degree at most two. Unit central differences are exact.
    directions = []
    for k in range(len(params)):
        plus, minus = params.copy(), params.copy()
        plus[k] += 1
        minus[k] -= 1
        upper, lower = moments(*plus), moments(*minus)
        dmu, ds = ((a - b)/2 for a, b in zip(upper, lower))
        directions.append((inv * dmu, inv * ds))
    fisher = mp.matrix([[n * (mp.fdot(a, sigma * b) + mp.fdot(x, y.T) / 2)
                         for b, y in directions] for a, x in directions])
    mp.cholesky(fisher)
    vcov = fisher**-1
    # Independent signs have excess kurtosis -2. Their fourth cumulants adjust
    # the quadratic score covariance, while the linear score covariance is unchanged.
    forms = [basis.T * x * inv * basis for _, x in directions]
    diagonal = mp.matrix([[a[k, k] for k in range(8)] for a in forms])
    robust = vcov * (fisher - n * diagonal * diagonal.T / 2) * vcov
    z = mp.sqrt(2) * mp.erfinv(mp.mpf(".95"))

    def inference(variance):
        change, v = mp.mpf(params[5]), mp.mpf(params[2])
        grad = mp.zeros(len(params), 1)
        grad[5] = 1 / mp.sqrt(v)
        grad[2] = -change / (2 * v**mp.mpf("1.5"))
        values = [mp.sqrt(v)]
        for estimate, se in [(change, mp.sqrt(variance[5, 5])),
                             (change / mp.sqrt(v), mp.sqrt(mp.fdot(grad, variance * grad)))]:
            stat = estimate / se
            values.extend([estimate, se, stat, mp.erfc(stat / mp.sqrt(2)),
                           estimate - z * se, estimate + z * se])
        return values

    rows = centered + mp.ones(n, 1) * mean.T
    return rows, {"ML": inference(vcov), "MLR": inference(robust)}


node = """
import { longitudinalInvariance } from './src/sem.ts'
import { readFileSync } from 'node:fs'
const rows = JSON.parse(readFileSync(0,'utf8'))
const waves = {pre: {F: ['x1','x2','x3']}, post: {F: ['y1','y2','y3']}}
const contrast = ({estimate,se,z,p,lower,upper}) => [estimate,se,z,p,lower,upper]
const out = {}
for (const estimator of ['ML','MLR']) {
  const result = longitudinalInvariance(rows, {waves, estimator})
  if (result.n !== rows.length || result.steps.length !== 4 ||
      result.steps.some(({proper,fit},i) => !proper || fit.df !== [5,7,9,12][i] ||
        !(Math.abs(fit.chi) <= 1e-12 && fit.srmr <= 1e-12)))
    throw new Error(JSON.stringify(result.steps))
  const [pair] = result.pairwiseMeans
  out[estimator] = [pair.referenceSD, ...contrast(pair), ...contrast(pair.standardized)]
}
console.log(JSON.stringify(out))
"""

r = """
d <- read.csv(file("stdin"))
model <- "
  A =~ x1 + b*x2 + c*x3
  B =~ y1 + b*y2 + c*y3
  x1 ~~ y1
  x2 ~~ y2
  x3 ~~ y3
  x1 ~ i*1
  x2 ~ j*1
  x3 ~ k*1
  y1 ~ i*1
  y2 ~ j*1
  y3 ~ k*1
  A ~~ v*A
  B ~ m*1
  effect := m / sqrt(v)
"
for (estimator in c("ML","MLR")) {
  fit <- lavaan::cfa(model, data=d, estimator=estimator)
  stopifnot(lavaan::lavInspect(fit,"converged"), lavaan::fitMeasures(fit,"df")==9)
  tab <- lavaan::parameterEstimates(fit)
  values <- tab[match(c("m","effect"),tab$label),c("est","se","z","pvalue","ci.lower","ci.upper")]
  cat(estimator, sprintf("%.17g",c(sqrt(tab$est[tab$label=="v"]),t(values))), "\n")
}
"""

first, low = reference(100)
second, high = reference(150)
assert first == second
rows = [dict(zip(columns, map(float, row))) for row in second.tolist()]
results = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", node],
                                            text=True, input=json.dumps(rows), cwd=package))
csv = ",".join(columns) + "\n" + "\n".join(",".join(map(str, row.values())) for row in rows)
output = subprocess.check_output(["Rscript", "--vanilla", "-e", r], input=csv + "\n", text=True)
lavaan = {key: list(map(float, values)) for key, *values in map(str.split, output.splitlines())}
for method, expected in high.items():
    assert all(abs(a-b) <= abs(b)*mp.mpf("1e-30") for a, b in zip(low[method], expected))
    for name, engine in [("PsychPen", results), ("R", lavaan)]:
        assert len(engine[method]) == len(expected)
        errors = [float(abs(a-b)/max(1, abs(b))) for a, b in zip(engine[method], expected)]
        failures = {i: e for i, e in enumerate(errors) if e > 1e-12}
        print("Longitudinal", method, name, len(errors)-len(failures), "/", len(errors),
              "max", max(errors), "above limit", failures)
        if name == "PsychPen":
            assert not failures

# Ternary margins mix independent items, identical items within each wave,
# repeated items across waves, and a common response on all six columns.
patterns = list(itertools.product((-1, 0, 1), repeat=6))
ternary = (patterns * 5 + [(a, a, a, b, b, b) for a, b, *_ in patterns] * 3
           + [x[:3]*2 for x in patterns] + [x[:1]*6 for x in patterns])


def ordinal_reference(digits):
    mp.dps = digits
    z = mp.sqrt(2) * mp.erfinv(mp.mpf(1)/3)
    density = mp.exp(-z*z/2) / mp.sqrt(2*mp.pi)

    def corner(a):
        # Equal-threshold bivariate normal probability via Owen's T.
        integral = total = mp.atan(a)
        weight, power = 1, a
        for k in range(1, digits):
            integral = power/(2*k-1) - integral
            power *= a*a
            weight *= -z*z/(2*k)
            total += weight * integral
        return mp.mpf(1)/3 - mp.exp(-z*z/2)*total/mp.pi

    def score(rho):
        a = mp.sqrt((1-rho)/(1+rho))
        c, d = corner(a), corner(1/a)
        e = mp.mpf(1)/3 - c - d
        f = mp.mpf(1)/3 - 2*e
        assert min(c, d, e, f) > 0
        # Cancel the common density factor. Diagonal cells have triple the off-diagonal counts.
        dc = mp.exp(-z*z/(1+rho))
        dd = -mp.exp(-z*z/(1-rho))
        de = -dc-dd
        return 6*dc/c + 2*dd/d + 4*de/e - 6*de/f

    rho = mp.findroot(score, (.4, .55))
    assert 0 < rho < 1 and abs(score(rho)) < mp.mpf("1e-80") and mp.diff(score, rho) < 0
    # By symmetry the wave location is the average of the two cut locations
    # over three items, divided by sqrt(rho). The influence of the average
    # cut for a response x in {-1,0,1} is -x / (2 phi(z)).
    n = len(ternary)
    ss = sum((sum(x[:3]) - sum(x[3:]))**2 for x in ternary)
    variance = ss / (36 * density**2 * rho * n)
    return mp.sqrt(variance * n**2 / (n-1)**3)


a, se = ordinal_reference(100), ordinal_reference(150)
assert abs(a-se) <= abs(se)*mp.mpf("1e-30")
ternary_node = """
import { longitudinalInvariance } from './src/sem.ts'
import { readFileSync } from 'node:fs'
const rows = JSON.parse(readFileSync(0,'utf8'))
const waves = {pre: {F: ['x1','x2','x3']}, post: {F: ['y1','y2','y3']}}
const {steps, pairwiseMeans:[pair]} = longitudinalInvariance(rows,{waves,estimator:'WLSMV'})
if (steps.length!==4 || steps.some(({proper,fit},i)=>!proper ||
    fit.df!==[5,7,9,12][i] || !(fit.srmr<=1e-12)))
  throw new Error(JSON.stringify(steps))
console.log(pair.estimate, pair.se)
"""
ternary_r = """
d <- read.csv(file("stdin"))
model <- "
  A =~ NA*x1 + a*x1 + b*x2 + c*x3
  B =~ NA*y1 + a*y1 + b*y2 + c*y3
  A ~~ 1*A
  B ~ m*1
  x1 ~~ y1
  x2 ~~ y2
  x3 ~~ y3
  x1 | r1*t1 + r2*t2
  x2 | s1*t1 + s2*t2
  x3 | u1*t1 + u2*t2
  y1 | r1*t1 + r2*t2
  y2 | s1*t1 + s2*t2
  y3 | u1*t1 + u2*t2
  y1 ~~ NA*y1
  y2 ~~ NA*y2
  y3 ~~ NA*y3
"
fit <- lavaan::cfa(model, data=d, estimator="WLSMV", ordered=names(d), parameterization="theta")
stopifnot(lavaan::lavInspect(fit,"converged"), lavaan::fitMeasures(fit,"df")==9)
t <- lavaan::parameterEstimates(fit)
cat(sprintf("%.17g", c(t$est[t$label=="m"], t$se[t$label=="m"])))
"""
rows = [dict(zip(columns, values)) for values in ternary]
pp = subprocess.check_output(["node", "--input-type=module", "-e", ternary_node],
                             text=True, input=json.dumps(rows), cwd=package)
csv = ",".join(columns) + "\n" + "\n".join(",".join(map(str, pattern)) for pattern in ternary)
lavaan = subprocess.check_output(["Rscript", "--vanilla", "-e", ternary_r], input=csv+"\n", text=True)
for name, values in [("PsychPen", pp), ("R", lavaan)]:
    change, error = map(mp.mpf, values.split())
    print("Longitudinal WLSMV", name, "mean and SE errors", float(abs(change)), float(abs(error-se)))
    if name == "PsychPen":
        assert abs(change) <= 1e-12 and abs(error-se) <= 1e-12
