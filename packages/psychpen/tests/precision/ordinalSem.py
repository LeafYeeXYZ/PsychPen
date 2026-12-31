"""Check binary regression and multigroup ordinal SEM on exact contingency tables.

用精确列联表核验二分类回归和多组有序题结构方程模型。
"""

import json
import subprocess
import sys
from itertools import combinations, product
from pathlib import Path

from mpmath import mp

package = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(package / "benchmarks/precision"))
sys.argv.append(str(package / "benchmarks/datasets"))
from common import cross
from ordinal import pair, thresholds


def binary(balanced=False):
    # P(Y=1|X=1)=.7, P(Y=1|X=-1)=.3 and P(Y=1|X=0)=.5.
    # Reflection separates slope information from both location parameters.
    n, v = (200, mp.mpf(1)) if balanced else (300, mp.mpf(2) / 3)
    p = mp.mpf(".7")
    b = mp.sqrt(2) * mp.erfinv(2 * p - 1)
    info = v * mp.npdf(b) ** 2 / (p * (1 - p))
    den = 1 + b * b * v
    cov = b * v / mp.sqrt(den)
    # The variance of X has influence X^2 - v, uncorrelated with the slope.
    gamma = (v * v / info + b * b * (1 + b * b * v / 2) ** 2 * v * (1 - v)) / den**3
    se = n / ((n - 1) * mp.sqrt((n - 1) * info))
    gamma_std = (v / info + b * b * (1 - v) / 4) / den**3
    std_se = n * mp.sqrt(gamma_std) / (n - 1)**mp.mpf("1.5")
    # Opposite group slopes give a common slope of zero. The scaled discrepancy
    # has one unit eigenvalue because only the two covariance moments differ.
    return [b, se, cov / mp.sqrt(v), std_se, 2 * (n - 1) * cov**2 / gamma]


def asymmetric(n):
    # Differentiate the polyserial likelihood directly on the probit slope
    # scale, with both margins estimated from the four cell counts.
    counts = [70, 30, n - 180, 80]

    def loglike(b, cells):
        freq = mp.matrix(cells) / sum(cells)
        q = freq[2] + freq[3]
        t = mp.sqrt(2) * mp.erfinv(2 * (freq[0] + freq[2]) - 1)
        cut = t * mp.sqrt(1 + b*b*q*(1-q))
        return sum(f * mp.log(mp.ncdf((-1)**(i % 2) * (cut - b * (i // 2 - q))))
                   for i, f in enumerate(freq))

    def score(b, *cells):
        return mp.diff(lambda z: loglike(z, cells), b)

    b = mp.findroot(lambda z: score(z, *counts), 1)
    curvature = mp.diff(lambda z: loglike(z, counts), b, 2)
    assert curvature < 0
    influence = mp.matrix([[
        -mp.diff(lambda z: score(b, *counts[:i], z, *counts[i+1:]), count) / curvature
        for i, count in enumerate(counts)
    ]])
    assert abs(mp.fdot(influence, counts)) < mp.mpf("1e-60")
    se = mp.sqrt(mp.fdot(influence, influence * mp.diag(counts)) * (mp.mpf(n)/(n-1))**3)
    return [b, se]


def measurement():
    # Exchangeable indicators and a reflected outcome give only two distinct
    # polychoric tables. In the first group the outcome coding is reversed.
    rows = []
    for a, b, c, y in product((-1, 0, 1), repeat=4):
        count = 16 + 3 * (a * b + a * c + b * c) + 2 * y * (a + b + c)
        rows += [(a + 1, b + 1, c + 1, y + 1)] * count
    n = len(rows)
    a, b, _, y = zip(*rows)
    cuts = thresholds(a)
    x, w = mp.gauss_quadrature(64 if mp.dps == 100 else 96, "legendre")
    rule = [((z + 1) / 2, weight / 2) for z, weight in zip(x, w)]
    r, ri = pair(a, b, cuts, cuts, rule, start=0)
    s, si = pair(a, y, cuts, cuts, rule, start=0)
    assert 0 < s**2 < r < 1
    phi = r / (1 - r)
    slope = s / mp.sqrt(phi * (r - s**2))
    pairs = list(combinations(range(4), 2))
    item = dict(zip(zip(a, b), ri))
    outcome = dict(zip(zip(a, y), si))
    cut_scores = [[(int(j <= k) - mp.ncdf(t)) / mp.npdf(t) for j in range(3)]
                  for k, t in enumerate(cuts)]
    influences = [[score[row[i]] for row in rows] for i in range(4) for score in cut_scores]
    influences += [
        [(item if j < 3 else outcome)[row[i], row[j]] for row in rows]
        for i, j in pairs
    ]
    # Reflect the two outcome thresholds and its three correlations.
    reflect = mp.eye(14)
    reflect[6, 6] = reflect[7, 7] = 0
    reflect[6, 7] = reflect[7, 6] = -1
    for k, (_, j) in enumerate(pairs):
        if j == 3:
            reflect[8 + k, 8 + k] = -1
    gamma = mp.zeros(28)
    gamma[14:, 14:] = cross(influences) / n
    gamma[:14, :14] = reflect * gamma[14:, 14:] * reflect.T
    weight = mp.diag([1 / gamma[i, i] for i in range(28)])

    def moments(*params):
        out = []
        for g in (0, 1):
            loading = [1, *params[:2], params[18 + g]]
            variance = params[12 + g]
            loc = 0 if not g else params[14]
            errors = [1, 1, 1, 1] if not g else [*params[15:18], 1]
            sd = [mp.sqrt(variance * z**2 + e) for z, e in zip(loading, errors)]
            limits = [*params[2:8], *params[8 + 2*g:10 + 2*g]]
            out.extend((t - loc * loading[i//2]) / sd[i//2] for i, t in enumerate(limits))
            out.extend(variance * loading[i] * loading[j] / (sd[i] * sd[j]) for i, j in pairs)
        return mp.matrix(out)

    base = [1, 1] + [t * mp.sqrt(1 + phi) for t in cuts] * 3
    tail = [phi, phi, 0, 1, 1, 1]
    free = base + [t * mp.sqrt(1 + phi * slope**2) for t in cuts] * 2 + tail + [-slope, slope]
    observed = mp.matrix([v for sign in (-1, 1)
                          for v in (cuts * 4 + [r if j < 3 else sign * s for i, j in pairs])])
    assert mp.norm(observed - moments(*free)) < mp.mpf("1e-60")
    d = mp.jacobian(moments, free)
    h = d.T * weight * d
    mp.cholesky(h)
    influence = h**-1 * d.T * weight
    vcov = influence * gamma * influence.T * n**2 / (n - 1)**3
    mp.cholesky(vcov)
    effect_se = mp.sqrt(vcov[18, 18] + vcov[19, 19] - 2 * vcov[18, 19])

    def standardized(*params):
        x = params[19] * mp.sqrt(params[13])
        return mp.matrix([x / mp.sqrt(1 + x*x)])

    grad = mp.jacobian(standardized, free)
    std_se = mp.sqrt((grad * vcov * grad.T)[0, 0])
    adj = (weight - weight * d * influence) * gamma
    trace = sum(adj[i, i] for i in range(28))
    chi = 8 - trace * mp.sqrt(8 / mp.fdot(adj, adj.T))

    # At the equal-slope solution only the six indicator-outcome correlations
    # have residuals. Their curvature affects just the common slope row and column.
    def restricted(*params):
        return moments(*params, params[-1])

    fixed = base + cuts * 2 + tail + [0]
    delta = mp.jacobian(restricted, fixed)
    residual = restricted(*fixed) - observed
    assert mp.norm(delta.T * weight * residual) < mp.mpf("1e-60")
    curvature = delta.T * weight * delta

    def common_score(*params):
        score = 0
        for g in (0, 1):
            v = params[12 + g]
            for k, (i, j) in enumerate(pairs):
                if j == 3:
                    l = [1, *params[:2]][i]
                    e = 1 if not g else params[15 + i]
                    index = 14*g + 8 + k
                    score += weight[index, index] * residual[index] * l*v / mp.sqrt(v*l*l + e)
        return mp.matrix([score])

    mixed = mp.jacobian(common_score, fixed)
    for i in range(18):
        curvature[18, i] += mixed[0, i]
        curvature[i, 18] += mixed[0, i]
    mp.cholesky(curvature)
    # A one-df test needs only the normal to the restricted tangent space.
    projection = (d.T * d)**-1 * d.T * delta
    null = mp.eye(20) - projection * (projection.T * projection)**-1 * projection.T
    normal = null[:, 18]
    assert mp.norm(normal) > mp.mpf("1e-5")
    assert mp.norm(projection.T * normal) < mp.mpf("1e-60")
    scale = mp.fdot(normal, vcov * normal) * (n - 1)**3 / (n**2 * mp.fdot(normal, h**-1 * normal))
    diff = (n - 1) * mp.fdot(residual, weight * residual) / scale
    return [slope, s / mp.sqrt(r), mp.sqrt(vcov[18, 18]), mp.sqrt(vcov[19, 19]),
            std_se, effect_se, chi, diff]


def reference(digits):
    mp.dps = digits
    return binary() + measurement() + binary(balanced=True) + asymmetric(200) + asymmetric(201)


node = """
import {sem} from './src/sem.ts'
const options = {estimator:'WLSMV', group:'g', orderedOutcomes:['y']}
const rows=[], observed=[], levels=[-1,0,1]
for (const g of [-1,1]) {
  for(const x of levels) for(let i=0;i<100;i++) observed.push({x,y:+(i<50+20*x*g),g})
  for(const a of levels) for(const b of levels) for(const c of levels) for(const y of levels)
    for(let i=0;i<16+3*(a*b+a*c+b*c)+g*2*y*(a+b+c);i++) rows.push({a,b,c,y,g})
}
function binary(data) {
  const fit = sem(data,{...options,equations:{y:['x']}})
  const p = fit.paths[1]
  return [p.estimate,p.se,p.standardized,p.standardizedSE,fit.likelihoodRatio.chiSquare]
}
function asymmetric(length) {
  const data=Array.from({length},(_,i)=>({x:+(i>=100),y:+(i<30||(i>=100&&i<180))}))
  const [p]=sem(data,{estimator:'WLSMV',orderedOutcomes:['y'],equations:{y:['x']}}).paths
  return [p.estimate,p.se]
}
const b=sem(rows,{...options,factors:{F:['a','b','c']},equations:{y:['F']}})
console.log(JSON.stringify([...binary(observed),b.paths[1].estimate,b.paths[1].standardized,
 b.paths[0].se,b.paths[1].se,
 b.paths[1].standardizedSE,b.differences[0].se,
 b.fit.chiSquare,b.likelihoodRatio.chiSquare,...binary(observed.filter(r=>r.x!==0)),
 ...asymmetric(200),...asymmetric(201)]))
"""

r = """
suppressPackageStartupMessages(library(lavaan))
obs <- expand.grid(g=c(-1,1),x=-1:1, r=1:100)
obs$y <- as.numeric(obs$r <=50+20*obs$x*obs$g)
binary <- function(eq) sem('y~x', obs, group='g', estimator='WLSMV', ordered='y',
   parameterization='theta', conditional.x=FALSE, fixed.x=FALSE, group.equal=eq)
single <- binary(NULL)
p <- subset(parameterEstimates(single, standardized=TRUE), op=="~" & group==2)
stdse <- function(fit) subset(standardizedSolution(fit), op=="~" & group==2)$se
values <- c(p$est, p$se, p$std.all, stdse(single), lavTestLRT(single,binary('regressions'))[2,'Chisq diff'])
d <- expand.grid(g=c(-1,1),a=-1:1, b=-1:1, c=-1:1,y=-1:1)
d <- d[rep(1:nrow(d),with(d,16+3*(a*b+a*c+b*c)+g*2*y*(a+b+c))),]
f <- function(eq) sem('F =~ a+b+c
F ~ c(0,NA)*1
a ~~ c(1,NA)*a
b ~~ c(1,NA)*b
c ~~ c(1,NA)*c
a ~ 0*1
b ~ 0*1
c ~ 0*1
y ~ 0*1
y ~~ 1*y
y ~ F',d,group='g',estimator='WLSMV',ordered=c('a','b','c','y'),parameterization='theta',conditional.x=FALSE,fixed.x=FALSE,group.equal=c('loadings','thresholds',eq),group.partial=c('y|t1','y|t2'))
a <- f(NULL); b <- f('regressions')
options(digits=17)
pe <- as.data.frame(parameterEstimates(a,standardized=T))

stopifnot(lavInspect(a, "converged"), lavInspect(b, "converged"))
p <- subset(pe, op=="~")
v <- vcov(a)[parTable(a)$free[parTable(a)$op=="~"],parTable(a)$free[parTable(a)$op=="~"]]
cat(sprintf("%.17g", c(values,p$est[2],p$std.all[2],p$se,stdse(a),
    sqrt(v[1,1]+v[2,2]-2*v[1,2]),fitMeasures(a,"chisq.scaled"),lavTestLRT(a,b)[2,'Chisq diff'])))
"""

low, high = reference(100), reference(150)
for x, y in zip(low, high):
    assert abs(x - y) <= abs(y) * mp.mpf("1e-30")
pp = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", node],
                                        cwd=package, text=True))
lavaan = list(map(float, subprocess.check_output(["Rscript", "--vanilla", "-e", r], text=True).split()))
labels = ["binary slope", "binary SE", "binary standardized", "binary standardized SE", "binary difference",
          "ordinal slope", "ordinal standardized", "SE 1", "SE 2", "ordinal standardized SE", "contrast SE", "fit", "difference"]
assert len(lavaan) == len(labels)
# lavaan's random-X WLSMV fit fails on the zero-variance influence column.
labels += ["balanced " + label for label in labels[:5]]
labels += ["100/100 slope", "100/100 SE", "100/101 slope", "100/101 SE"]
assert len(pp) == len(high) == len(labels)
for i, (label, target, a) in enumerate(zip(labels, high, pp)):
    print(label, mp.nstr(target, 20), "PsychPen error", float(abs(a-target)/max(1, abs(target))))
    if i < len(lavaan):
        b = lavaan[i]
        print("R error", float(abs(b-target)/max(1, abs(target))), "absolute difference", abs(a-b))
    assert abs(a-target) <= max(1, abs(target)) * mp.mpf("1e-12")
